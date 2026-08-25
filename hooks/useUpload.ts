"use client"

import { generateFlashcards } from "@/actions/generateFlashcards";
import { saveFileMetadata } from "@/actions/saveFileMetadata";
// import { generateEmbeddings } from "@/actions/generateEmbeddings";
import { supabase, supabaseBucket } from "@/lib/supabase";
import { useUser } from "@clerk/nextjs";

import { useCallback, useState } from "react"
import { v4 as uuidv4 } from "uuid";

export enum StatusText {
    UPLOADING = "Uploading file...",
    UPLOADED = "File uploaded successfully",
    SAVING = "Saving file to database...",
    GENERATING = "Generating your flashcards... Almost done",
    FAILED = "Upload failed"
}

export type Status = StatusText;

function useUpload() {
    const [progress, setProgress] = useState<number | null>(null);
    const [fileId, setfileId] = useState<string | null>(null);
    const [status, setStatus] = useState<Status | null>(null);
    const [error, setError] = useState<string | null>(null);
    const { user } = useUser();

    const handleUpload = useCallback(async (file: File) => {
        if (!user || !file) {
            setError("Please sign in and choose a PDF to upload.");
            return;
        }

        setError(null);
        setProgress(0);
        const fileIdToUploadTo = uuidv4();
        const storagePath = `users/${user.id}/files/${fileIdToUploadTo}`;

        try {
            setStatus(StatusText.UPLOADING);
            const { error: uploadError } = await supabase.storage
                .from(supabaseBucket)
                .upload(storagePath, file, { cacheControl: "3600", upsert: false });

            if (uploadError) {
                throw uploadError;
            }

            setProgress(100);
            setStatus(StatusText.UPLOADED);
            const { data: publicUrlData } = supabase.storage
                .from(supabaseBucket)
                .getPublicUrl(storagePath);

            if (!publicUrlData.publicUrl) {
                throw new Error("Could not create a URL for the uploaded PDF.");
            }

            setStatus(StatusText.SAVING);
            await saveFileMetadata({
                fileId: fileIdToUploadTo,
                name: file.name,
                size: file.size,
                type: file.type,
                downloadUrl: publicUrlData.publicUrl,
                ref: storagePath,
            });

            setStatus(StatusText.GENERATING);
            await generateFlashcards(fileIdToUploadTo);
            setfileId(fileIdToUploadTo);
            setProgress(null);
        } catch (uploadError) {
            console.error("Error uploading or processing the file", uploadError);
            setStatus(StatusText.FAILED);
            setError(uploadError instanceof Error ? uploadError.message : "Unable to upload or process the file.");
            setProgress(null);
        }
    }, [user]);
    return { progress, status, fileId, error, handleUpload }
}

export default useUpload
