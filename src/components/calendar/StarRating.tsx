import { useState, useEffect } from "react";
import { Star } from "lucide-react";
import { UseFormSetValue } from "react-hook-form";
import { newTradeFormSchema } from "@/zodSchema/schema";
import { z } from "zod";

interface StarRatingProps {
    maxRating?: number;
    setValue: UseFormSetValue<z.infer<typeof newTradeFormSchema>>;
    rating?: number;
}

export function StarRating({ maxRating = 5, setValue, rating: initialRating = 0 }: StarRatingProps) {
    const [rating, setRating] = useState<number>(initialRating);
    const [hover, setHover] = useState<number>(0);

    // Update rating when initialRating prop changes (for edit mode)
    useEffect(() => {
        setRating(initialRating);
    }, [initialRating]);

    return (
        <div id="rating" role="group" aria-label="Trade rating" className="flex items-center gap-2">
            {[...Array(maxRating)].map((_, index) => {
                const ratingValue = index + 1;
                const isActive = ratingValue <= (hover || rating);
                const isSelected = rating === ratingValue;
                return (
                    <button
                        key={ratingValue}
                        type="button"
                        aria-label={`Rate ${ratingValue} out of ${maxRating} stars${isSelected ? " (click to clear)" : ""}`}
                        aria-pressed={isSelected}
                        className="p-1.5 rounded-md cursor-pointer hover:bg-zinc-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900"
                        onMouseEnter={() => setHover(ratingValue)}
                        onMouseLeave={() => setHover(0)}
                        onClick={() => {
                            const nextRating = rating === ratingValue ? 0 : ratingValue;
                            setRating(nextRating);
                            setValue("rating", nextRating, { shouldDirty: true });
                        }}>
                        <Star
                            aria-hidden="true"
                            className={`h-5 w-5 ${isActive
                                ? "fill-amber-400 text-amber-500"
                                : "text-zinc-300"
                                }`}
                        />
                    </button>
                );
            })}
            {rating > 0 && (
                <button
                    type="button"
                    onClick={() => {
                        setRating(0);
                        setValue("rating", 0, { shouldDirty: true });
                    }}
                    className="ml-1 text-xs text-zinc-500 hover:text-zinc-800 underline"
                >
                    Clear
                </button>
            )}
        </div>
    );
}
