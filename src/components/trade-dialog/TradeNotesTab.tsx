"use client";

import { useState, useEffect } from "react";
import { Trades } from "@/types";
import { parseTradeNotes, TradeNote } from "@/lib/tradeNotes";
import { updateTradeNotes } from "@/server/actions/trades";
import { useAppDispatch } from "@/redux/store";
import { updateTradeInList } from "@/redux/slices/tradeRecordsSlice";
import { updateTradeInFilteredList } from "@/redux/slices/historyPageSlice";
import { toast } from "sonner";
import { v4 as uuidv4 } from "uuid";
import dayjs from "dayjs";
import { Plus, Trash2, Edit2, Check, X, MessageSquare } from "lucide-react";
import { Button } from "../ui/button";

interface TradeNotesTabProps {
    existingTrade: Trades;
    currentNotes?: string;
    onNotesChange?: (notesJson: string) => void;
}

const CATEGORY_STYLES = {
    thesis: "bg-blue-50 text-blue-700 border-blue-200",
    management: "bg-purple-50 text-purple-700 border-purple-200",
    execution: "bg-orange-50 text-orange-700 border-orange-200",
    review: "bg-emerald-50 text-emerald-700 border-emerald-200",
    general: "bg-zinc-100 text-zinc-700 border-zinc-200",
};

const CATEGORY_LABELS = {
    thesis: "Thesis",
    management: "Management",
    execution: "Execution",
    review: "Review",
    general: "General",
};

export const TradeNotesTab = ({ existingTrade, currentNotes, onNotesChange }: TradeNotesTabProps) => {
    const dispatch = useAppDispatch();
    const effectiveNotes = currentNotes !== undefined ? currentNotes : existingTrade.notes;
    const [notes, setNotes] = useState<TradeNote[]>([]);
    const [newNoteText, setNewNoteText] = useState("");
    const [newNoteCategory, setNewNoteCategory] = useState<TradeNote["category"]>("general");
    const [isSaving, setIsSaving] = useState(false);
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    
    // Edit state
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editingText, setEditingText] = useState("");
    const [editingCategory, setEditingCategory] = useState<TradeNote["category"]>("general");

    useEffect(() => {
        setNotes(parseTradeNotes(effectiveNotes, existingTrade.openDate, existingTrade.id));
    }, [effectiveNotes, existingTrade.openDate, existingTrade.id]);

    const handleSaveNotes = async (updatedNotes: TradeNote[]): Promise<boolean> => {
        setIsSaving(true);
        try {
            const notesJson = JSON.stringify(updatedNotes);
            const result = await updateTradeNotes(existingTrade.id, notesJson);
            
            if (result.success) {
                setNotes(updatedNotes);
                
                dispatch(updateTradeInList({
                    ...existingTrade,
                    notes: notesJson
                }));
                dispatch(updateTradeInFilteredList({
                    ...existingTrade,
                    notes: notesJson
                }));
                
                if (onNotesChange) {
                    onNotesChange(notesJson);
                }
                return true;
            } else {
                toast.error(result.error || "Failed to save note changes");
                return false;
            }
        } catch {
            toast.error("Failed to save note changes");
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    const handleAddNote = async (e?: React.FormEvent | React.MouseEvent) => {
        e?.preventDefault();
        if (!newNoteText.trim() || isSaving) return;

        const newNote: TradeNote = {
            id: uuidv4(),
            createdAt: new Date().toISOString(),
            text: newNoteText.trim(),
            category: newNoteCategory,
        };

        const updatedNotes = [newNote, ...notes];
        const ok = await handleSaveNotes(updatedNotes);
        if (ok) {
            setNewNoteText("");
            setNewNoteCategory("general");
            toast.success("Note added successfully");
        }
    };

    const handleDeleteNote = async (id: string) => {
        if (isSaving) return;
        const updatedNotes = notes.filter(n => n.id !== id);
        const ok = await handleSaveNotes(updatedNotes);
        if (ok) {
            setConfirmDeleteId(null);
            toast.success("Note deleted");
        }
    };

    const startEditing = (note: TradeNote) => {
        setConfirmDeleteId(null);
        setEditingId(note.id);
        setEditingText(note.text);
        setEditingCategory(note.category || "general");
    };

    const cancelEditing = () => {
        setEditingId(null);
        setEditingText("");
    };

    const handleSaveEdit = async (id: string) => {
        if (!editingText.trim() || isSaving) return;

        const updatedNotes = notes.map(n => {
            if (n.id === id) {
                return {
                    id: n.id,
                    createdAt: n.createdAt,
                    text: editingText.trim(),
                    category: editingCategory,
                    updatedAt: new Date().toISOString(),
                };
            }
            return n;
        });

        const ok = await handleSaveNotes(updatedNotes);
        if (ok) {
            setEditingId(null);
            setEditingText("");
            toast.success("Note updated");
        }
    };

    return (
        <div className="flex flex-col gap-4">
            {/* Trade Info Summary header */}
            <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-3 flex justify-between items-center text-xs">
                <div>
                    <span className="font-semibold text-zinc-700">Trade: </span>
                    <span className="uppercase font-medium text-zinc-700">{existingTrade.symbolName}</span>
                    <span className={`ml-2 px-1.5 py-0.5 rounded text-xs font-semibold text-white ${
                        existingTrade.positionType === "sell" ? "bg-rose-700" : "bg-emerald-700"
                    }`}>
                        {existingTrade.positionType === "buy" ? "Long" : "Short"}
                    </span>
                </div>
                <div className="text-zinc-500 font-mono tabular-nums">
                    Opened {dayjs(existingTrade.openDate).format("DD MMM YYYY")}
                </div>
            </div>

            {/* Add Note Form */}
            <div className="border border-zinc-200 rounded-lg p-4 bg-white flex flex-col gap-3">
                <div>
                    <h4 className="text-xs font-semibold text-zinc-700">Add Trade Update</h4>
                    <p className="text-xs text-zinc-500 mt-0.5">
                        Notes save immediately on their own. Other tabs save when you click Update Trade.
                    </p>
                </div>
                
                <div className="flex gap-2">
                    <div className="flex flex-col flex-1 gap-1">
                        <label htmlFor="new-trade-note" className="sr-only">New trade note</label>
                        <textarea
                            id="new-trade-note"
                            value={newNoteText}
                            onChange={(e) => setNewNoteText(e.target.value)}
                            placeholder="Thesis reasoning, scale in/out, execution speed, post-trade review…"
                            rows={3}
                            className="w-full text-sm rounded-md border border-zinc-200 px-3 py-2 resize-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:border-zinc-400 transition-colors"
                        />
                    </div>
                </div>
                
                <div className="flex justify-between items-center gap-2">
                    <div className="flex items-center gap-2">
                        <label htmlFor="new-note-category" className="text-xs font-medium text-zinc-600">Category:</label>
                        <select
                            id="new-note-category"
                            value={newNoteCategory}
                            onChange={(e) => setNewNoteCategory(e.target.value as TradeNote["category"])}
                            className="text-xs rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:border-zinc-400 transition-colors"
                        >
                            <option value="general">General</option>
                            <option value="thesis">Thesis</option>
                            <option value="management">Management</option>
                            <option value="execution">Execution</option>
                            <option value="review">Post-Trade Review</option>
                        </select>
                    </div>

                    <Button 
                        type="button" 
                        onClick={handleAddNote}
                        size="sm" 
                        disabled={isSaving || !newNoteText.trim()}
                        className="gap-1.5 bg-zinc-900 text-white hover:bg-zinc-800"
                    >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        {isSaving ? "Saving…" : "Add Note"}
                    </Button>
                </div>
            </div>

            {/* Notes Timeline */}
            <div className="flex flex-col gap-3">
                <h4 className="text-xs font-semibold text-zinc-600 px-1">Note Logs ({notes.length})</h4>
                
                {notes.length === 0 ? (
                    <div className="border border-dashed border-zinc-200 rounded-lg p-8 text-center text-zinc-500 flex flex-col items-center justify-center gap-2">
                        <MessageSquare className="w-8 h-8 opacity-40 text-zinc-400" aria-hidden="true" />
                        <p className="text-xs">No updates recorded for this trade yet.</p>
                        <p className="text-xs text-zinc-500">Document your trade thesis or execution updates above.</p>
                    </div>
                ) : (
                    <div className="space-y-3 relative border-l border-zinc-200 pl-4 ml-2">
                        {notes.map((note) => {
                            const isEditing = editingId === note.id;
                            const isConfirmingDelete = confirmDeleteId === note.id;
                            const catStyle = CATEGORY_STYLES[note.category || "general"];
                            const catLabel = CATEGORY_LABELS[note.category || "general"];

                            return (
                                <div key={note.id} className="relative group bg-white border border-zinc-200 rounded-lg p-3">
                                    {/* Timeline dot */}
                                    <div className="absolute -left-[21px] top-4 w-2.5 h-2.5 rounded-full bg-zinc-300 border-2 border-white" aria-hidden="true" />

                                    {isEditing ? (
                                        <div className="flex flex-col gap-2">
                                            <div className="flex items-center gap-2 mb-1">
                                                <label htmlFor={`edit-cat-${note.id}`} className="text-xs font-medium text-zinc-600">Category:</label>
                                                <select
                                                    id={`edit-cat-${note.id}`}
                                                    value={editingCategory}
                                                    onChange={(e) => setEditingCategory(e.target.value as TradeNote["category"])}
                                                    className="text-xs rounded-md border border-zinc-200 bg-white px-2 py-1 text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:border-zinc-400"
                                                >
                                                    <option value="general">General</option>
                                                    <option value="thesis">Thesis</option>
                                                    <option value="management">Management</option>
                                                    <option value="execution">Execution</option>
                                                    <option value="review">Post-Trade Review</option>
                                                </select>
                                            </div>
                                            <label htmlFor={`edit-text-${note.id}`} className="sr-only">Edit note text</label>
                                            <textarea
                                                id={`edit-text-${note.id}`}
                                                value={editingText}
                                                onChange={(e) => setEditingText(e.target.value)}
                                                rows={3}
                                                className="w-full text-sm rounded-md border border-zinc-200 p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:border-zinc-400"
                                            />
                                            <div className="flex gap-2 justify-end mt-1">
                                                <Button 
                                                    type="button"
                                                    size="sm" 
                                                    variant="outline" 
                                                    onClick={cancelEditing}
                                                    disabled={isSaving}
                                                    className="h-8 px-2"
                                                >
                                                    <X className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                                                    Cancel
                                                </Button>
                                                <Button 
                                                    type="button"
                                                    size="sm" 
                                                    disabled={isSaving || !editingText.trim()}
                                                    onClick={() => handleSaveEdit(note.id)}
                                                    className="h-8 px-2 bg-zinc-900 text-white hover:bg-zinc-800"
                                                >
                                                    <Check className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                                                    {isSaving ? "Saving…" : "Save"}
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div>
                                            {/* Note Header */}
                                            <div className="flex justify-between items-start gap-2 mb-1.5">
                                                <span className={`text-xs px-2 py-0.5 rounded font-medium border ${catStyle}`}>
                                                    {catLabel}
                                                </span>
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-xs text-zinc-500 font-mono tabular-nums">
                                                        {dayjs(note.createdAt).format("DD MMM YYYY, HH:mm")}
                                                        {note.updatedAt && ` (Edited ${dayjs(note.updatedAt).format("DD MMM YYYY, HH:mm")})`}
                                                    </span>
                                                    {isConfirmingDelete ? (
                                                        <div className="flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                disabled={isSaving}
                                                                onClick={() => setConfirmDeleteId(null)}
                                                                className="px-2 py-0.5 text-xs rounded border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                                                            >
                                                                Cancel
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={isSaving}
                                                                onClick={() => handleDeleteNote(note.id)}
                                                                className="px-2 py-0.5 text-xs rounded bg-rose-700 text-white hover:bg-rose-800"
                                                            >
                                                                {isSaving ? "…" : "Delete"}
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <div className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 flex items-center gap-1 transition-opacity">
                                                            <button
                                                                type="button"
                                                                onClick={() => startEditing(note)}
                                                                disabled={isSaving}
                                                                aria-label="Edit note"
                                                                className="p-1 text-zinc-500 hover:text-zinc-800 hover:bg-zinc-100 rounded transition-colors"
                                                                title="Edit note"
                                                            >
                                                                <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setConfirmDeleteId(note.id)}
                                                                disabled={isSaving}
                                                                aria-label="Delete note"
                                                                className="p-1 text-zinc-500 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors"
                                                                title="Delete note"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Note Content */}
                                            <p className="text-sm text-zinc-700 whitespace-pre-wrap leading-relaxed">
                                                {note.text}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};
