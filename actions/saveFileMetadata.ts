"use server";

import { adminDb } from "@/firebaseAdmin";
import { auth } from "@clerk/nextjs/server";

interface FileMetadata {
    fileId: string;
    name: string;
    size: number;
    type: string;
    downloadUrl: string;
    ref: string;
}

export async function saveFileMetadata(metadata: FileMetadata) {
    const { userId } = await auth();

    if (!userId) {
        throw new Error("Please sign in before uploading a file.");
    }

    if (!metadata.fileId || !metadata.name || !metadata.downloadUrl || !metadata.ref) {
        throw new Error("The uploaded file metadata is incomplete.");
    }

    await adminDb.collection("users").doc(userId).collection("files").doc(metadata.fileId).set({
        name: metadata.name,
        size: metadata.size,
        type: metadata.type,
        downloadUrl: metadata.downloadUrl,
        ref: metadata.ref,
        createdAt: new Date(),
    });
}
