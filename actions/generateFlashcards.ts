"use server"

import { adminDb } from "@/firebaseAdmin";
import { auth } from "@clerk/nextjs/server";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import axios from "axios";

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || "openrouter/free";
const MAX_SOURCE_CHARACTERS = 16_000;

type Flashcard = {
    question: string;
    answer: string;
};

function parseFlashcards(content: string): Flashcard[] {
    const json = content
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "");
    const parsed: unknown = JSON.parse(json);

    if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error("The AI response did not contain any flashcards.");
    }

    const flashcards = parsed.filter(
        (card): card is Flashcard =>
            typeof card === "object" &&
            card !== null &&
            typeof (card as Flashcard).question === "string" &&
            typeof (card as Flashcard).answer === "string"
    );

    if (flashcards.length === 0) {
        throw new Error("The AI response did not contain valid flashcards.");
    }

    return flashcards;
}

export async function generateFlashcards(docId: string) {
    const { userId } = await auth();

    if (!userId) {
        throw new Error("User not found");
    }

    if (!OPENROUTER_API_KEY) {
        throw new Error("Flashcard generation is not configured. Add OPENROUTER_API_KEY to the server environment.");
    }

    try {
        console.log("Fetching download URL from Firestore database");
        const firebaseRef = await adminDb
            .collection("users").doc(userId).collection("files").doc(docId).get();
        
        const downloadUrl = firebaseRef.data()?.downloadUrl;

        if (!downloadUrl) {
            throw new Error("Download URL not found");
        }

        const pdfResponse = await fetch(downloadUrl);
        if (!pdfResponse.ok) {
            throw new Error("Could not download the uploaded PDF.");
        }
        const pdfBlob = await pdfResponse.blob();

        const loader = new PDFLoader(pdfBlob);
        const docs = await loader.load();

        console.log("--- Splitting the document into smaller parts... ---");
        const splitter = new RecursiveCharacterTextSplitter();
        const splitDocs = await splitter.splitDocuments(docs);

        const pdfText = splitDocs.map(doc => doc.pageContent).join(" ").trim();
        if (!pdfText) {
            throw new Error("No selectable text was found in this PDF. Please upload a text-based PDF.");
        }

        // Keeping the prompt bounded avoids slow or rejected requests for large PDFs.
        const sourceText = pdfText.slice(0, MAX_SOURCE_CHARACTERS);
        const prompt = `Create up to 12 useful study flashcards from the source below. Return only a valid JSON array. Every item must have non-empty "question" and "answer" strings.\n\nSource:\n${sourceText}`;

        const response = await axios.post(
            "https://openrouter.ai/api/v1/chat/completions",
            {
                model: OPENROUTER_MODEL,
                messages: [{ role: "user", content: prompt }],
            },
            {
                headers: {
                    Authorization: `Bearer ${OPENROUTER_API_KEY}`,
                    "Content-Type": "application/json",
                },
                timeout: 60_000,
            }
        );

        // Log the raw response data for debugging
        const flashcardsText = response.data.choices[0].message.content.trim();
        console.log("Raw flashcards text:", flashcardsText);

        let flashcards: Flashcard[];
        try {
            flashcards = parseFlashcards(flashcardsText);
        } catch (error) {
            console.error("Error parsing flashcards JSON:", error);
            throw error instanceof Error ? error : new Error("Failed to parse the flashcards response.");
        }

        await adminDb.collection("users").doc(userId).collection("flashcards").doc(docId).set({
            flashcards,
            createdAt: new Date(),
        });

        console.log("Flashcards generated and saved successfully.");
    } catch (error) {
        console.error("Error generating flashcards:", error);
        if (axios.isAxiosError(error)) {
            const message = error.code === "ECONNABORTED"
                ? "Flashcard generation timed out. Please try a shorter PDF."
                : error.response?.data?.error?.message || "The AI service could not generate flashcards. Please try again.";
            throw new Error(message);
        }
        throw error instanceof Error ? error : new Error("Failed to generate flashcards.");
    }
}
