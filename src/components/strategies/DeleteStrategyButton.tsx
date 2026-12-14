"use client";

import { deleteLocalStrategy } from "@/redux/slices/strategySlice";
import { clearDeletedStrategyFromTrades } from "@/redux/slices/tradeRecordsSlice";
import { useAppDispatch } from "@/redux/store";
import { deleteStrategyFromDB } from "@/server/actions/strategies";
import { Strategy } from "@/types/strategies.types";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useRef, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "../ui/dialog";
import { CustomButton } from "../CustomButton";

export default function DeleteStrategyButton({
    strategy,
}: {
    strategy: Strategy;
}) {
    const [isLoading, setIsLoading] = useState(false);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const deleting = useRef(false);
    const dispatch = useAppDispatch();
    const router = useRouter();
    const handleDeleteStrategy = async (e?: React.MouseEvent) => {
        e?.preventDefault();
        e?.stopPropagation();

        if (deleting.current) return;
        deleting.current = true;
        setIsLoading(true);
        try {
            const result = await deleteStrategyFromDB(strategy.id);
            if (!result?.success) throw new Error(result?.error || "Failed to delete strategy");
            dispatch(deleteLocalStrategy({ id: strategy.id }));
            dispatch(clearDeletedStrategyFromTrades({ strategyId: strategy.id }));
            setIsDialogOpen(false);
            toast.success("Strategy deleted successfully!");
            router.refresh();
        } catch (error) {
            console.error("Failed to delete strategy:", error);
            if (error instanceof Error) {
                toast.error(error.message);
            } else {
                toast.error("Unknown error occurred!");
            }
        } finally {
            deleting.current = false;
            setIsLoading(false);
        }
    };
    return (
        <Dialog open={isDialogOpen} onOpenChange={(open) => { if (!deleting.current) setIsDialogOpen(open); }}>
            <DialogTrigger asChild>
                <button
                    type="button"
                    disabled={isLoading}
                    aria-label={`Delete ${strategy.strategyName}`}
                    className="p-2 rounded-md text-zinc-500 hover:bg-rose-50 hover:text-rose-700 disabled:hover:bg-transparent disabled:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400">
                    <Trash2 size={16} aria-hidden="true" />
                </button>
            </DialogTrigger>
            <DialogContent
                className="max-w-sm"
                aria-busy={isLoading}
                onEscapeKeyDown={(e) => {
                    if (deleting.current) e.preventDefault();
                }}
                onPointerDownOutside={(e) => {
                    if (deleting.current) e.preventDefault();
                }}
            >
                <div className="sm:max-w-[380px] flex flex-col justify-between min-h-[120px]">
                    <DialogHeader className="mb-2">
                        <DialogTitle className="text-lg">
                            Delete strategy
                        </DialogTitle>
                        <DialogDescription className="text-sm text-zinc-600">
                            Do you want to delete &ldquo;{strategy.strategyName}&rdquo;? Existing trades linked to this strategy will keep their recorded rule snapshots, but will no longer be linked.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex gap-3 justify-end mt-6">
                        <DialogClose asChild>
                            <CustomButton isBlack={false} type="button" disabled={isLoading}>
                                Cancel
                            </CustomButton>
                        </DialogClose>
                        <button
                            type="button"
                            disabled={isLoading}
                            onClick={handleDeleteStrategy}
                            className="px-4 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-md transition-colors disabled:opacity-50"
                        >
                            {isLoading ? "Deleting…" : "Delete"}
                        </button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
