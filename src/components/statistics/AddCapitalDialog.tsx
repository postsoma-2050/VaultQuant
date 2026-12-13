"use client";

import React, { useEffect, useState } from "react";
import {
    Dialog,
    DialogTrigger,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogDescription,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { CustomButton } from "../CustomButton";
import { CirclePlus } from "lucide-react";
import { useForm } from "react-hook-form";
import { addCapitalFormSchema } from "@/zodSchema/schema";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { addCapitalOrUpdate } from "@/server/actions/user";
import { toast } from "sonner";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { changeLocalCapital } from "@/redux/slices/statisticsSlice";

interface AddCapitalDialogProps {
    trigger?: React.ReactNode;
}

export default function AddCapitalDialog({ trigger }: AddCapitalDialogProps) {
    const [open, setOpen] = useState(false);

    const dispatch = useAppDispatch();
    const existingCapital = useAppSelector((state) => state.statistics?.capital);

    const {
        register,
        handleSubmit,
        setValue,
        formState: { errors, isSubmitting },
    } = useForm<z.infer<typeof addCapitalFormSchema>>({
        resolver: zodResolver(addCapitalFormSchema),
        defaultValues: {
            capital: existingCapital ?? "",
        },
    });

    useEffect(() => {
        if (open && existingCapital !== undefined) {
            setValue("capital", existingCapital);
        }
    }, [open, existingCapital, setValue]);

    const onSubmit = async ({ capital }: { capital: string }) => {
        try {
            const data = await addCapitalOrUpdate(capital);
            if (data?.error) {
                toast.error("An error occurred. Please try again.");
                return;
            }
            toast.success("Starting capital updated successfully.");
            dispatch(changeLocalCapital(capital));
            setOpen(false);
        } catch {
            toast.error("An error occurred. Please try again.");
        }
    };
    return (
        <Dialog open={open} onOpenChange={(nextOpen) => setOpen(nextOpen)}>
            <DialogTrigger asChild>
                {trigger || (
                    <CustomButton isBlack={false}>
                        <div className="flex items-center gap-2">
                            <CirclePlus size={16} aria-hidden="true" />
                            Set Starting Capital
                        </div>
                    </CustomButton>
                )}
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
                <form onSubmit={handleSubmit(onSubmit)}>
                    <DialogHeader>
                        <DialogTitle className="text-lg">
                            Set Starting Capital
                        </DialogTitle>
                        <DialogDescription className="text-xs text-zinc-500 mt-1.5">
                            Enter the initial amount of capital you allocated at the start. Do not enter your current balance, as realized results and live equity are calculated automatically.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex flex-col gap-2 py-4">
                        <Label htmlFor="capital" className="text-xs font-medium text-zinc-700">
                            Starting capital (USD)
                        </Label>
                        <Input
                            id="capital"
                            {...register("capital")}
                            className="font-mono tabular-nums"
                            placeholder="Enter starting capital (e.g. 10000)"
                        />
                        {errors.capital && (
                            <span className="text-xs text-rose-700">
                                {errors.capital.message}
                            </span>
                        )}
                    </div>
                    <DialogFooter className="gap-2 sm:gap-2">
                        <CustomButton
                            isBlack={false}
                            type="button"
                            onClick={() => setOpen(false)}
                            disabled={isSubmitting}
                        >
                            Cancel
                        </CustomButton>
                        <CustomButton isBlack type="submit" disabled={isSubmitting}>
                            {isSubmitting ? "Saving..." : "Save changes"}
                        </CustomButton>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
