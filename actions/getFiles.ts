"use server";

import { adminDb } from "@/firebaseAdmin";
import { auth } from "@clerk/nextjs/server";

export interface UserFile {
    id: string;
    name: string;
    ref: string;
}

export async function getFiles(): Promise<UserFile[]> {
    const { userId } = await auth();

    if (!userId) {
        throw new Error("Please sign in to view your files.");
    }

    const snapshot = await adminDb.collection("users").doc(userId).collection("files").get();
    return snapshot.docs.map((document) => {
        const data = document.data();
        return {
            id: document.id,
            name: typeof data.name === "string" ? data.name : "Untitled file",
            ref: typeof data.ref === "string" ? data.ref : document.id,
        };
    });
}
