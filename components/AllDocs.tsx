"use client"

import { useEffect, useState } from 'react';
import { getFiles, UserFile } from '@/actions/getFiles';
import { deleteFlashcardSet } from '@/actions/deleteFlashcardSet';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Link from 'next/link';
import { Button } from './ui/button';
import { Trash2 } from 'lucide-react';

function AllDocs() {
    const [files, setFiles] = useState<UserFile[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    useEffect(() => {
        const fetchFiles = async () => {
            try {
                setFiles(await getFiles());
            } catch (err) {
                setError(err instanceof Error ? err.message : "Unable to load files.");
            } finally {
                setLoading(false);
            }
        };

        fetchFiles();
    }, []);

    const handleDelete = async (file: UserFile) => {
        if (!window.confirm(`Delete “${file.name}” and all of its flashcards? This cannot be undone.`)) {
            return;
        }

        setDeletingId(file.id);
        setError(null);
        try {
            await deleteFlashcardSet(file.id);
            setFiles((currentFiles) => currentFiles.filter((item) => item.id !== file.id));
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to delete the deck.");
        } finally {
            setDeletingId(null);
        }
    };

    if (loading) return (
        <div className='flex justify-center itemscenter'>
            <span className="loading loading-dots loading-lg"></span>
        </div>
    );
    if (error) return <p className="text-center mt-10 text-red-500">Error: {error}</p>;

    return (
        <div className="flex flex-col items-center justify-center">
            <Card className="w-[80%] h-[80%] mx-auto">
                <CardHeader>
                    <CardTitle className="text-center">Your Files</CardTitle>
                </CardHeader>
                <CardContent>
                    {files.length === 0 ? (
                        <p className="text-center text-gray-500">No files available.</p>
                    ) : (
                        <ul>
                            {files.map((file) => (
                                <li key={file.id} className="border-b py-2 flex items-center justify-between gap-3">
                                    <Link href={`/dashboard/flashcards/${file.id}`}>{file.name.split(".")[0]}</Link>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Delete ${file.name}`}
                                        disabled={deletingId === file.id}
                                        onClick={() => handleDelete(file)}
                                    >
                                        <Trash2 className="h-4 w-4 text-red-600" />
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

export default AllDocs;
