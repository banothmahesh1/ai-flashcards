"use server";

import { adminDb } from "@/firebaseAdmin";
import { supabaseAdmin, supabaseAdminBucket } from "@/lib/supabaseAdmin";
import { auth } from "@clerk/nextjs/server";

export async function deleteFlashcardSet(fileId: string) {
    const { userId } = await auth();

    if (!userId) {
        throw new Error("Please sign in before deleting a deck.");
    }

    if (!fileId) {
        throw new Error("A flashcard deck ID is required.");
    }

    const userRef = adminDb.collection("users").doc(userId);
    const fileRef = userRef.collection("files").doc(fileId);
    const fileSnapshot = await fileRef.get();

    if (!fileSnapshot.exists) {
        // A duplicate click or a stale dashboard should not make deletion look
        // like an error after the deck has already been removed.
        return { success: true, alreadyDeleted: true };
    }

    const storagePath = fileSnapshot.data()?.ref;

    await Promise.all([
        fileRef.delete(),
        userRef.collection("flashcards").doc(fileId).delete(),
    ]);

    if (typeof storagePath === "string" && storagePath) {
        const { error } = await supabaseAdmin.storage
            .from(supabaseAdminBucket)
            .remove([storagePath]);

        // The deck is already deleted, so an unavailable storage service should not
        // make the user retry and accidentally see a misleading failure.
        if (error) {
            console.error("Deleted deck records, but could not delete its PDF:", error);
        }
    }

    return { success: true };
}
