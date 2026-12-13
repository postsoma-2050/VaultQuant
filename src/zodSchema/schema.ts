import { z } from "zod";

const ruleSchema = z.object({
    id: z.string(),
    rule: z.string(),
    satisfied: z.boolean(),
    priority: z.enum(["low", "medium", "high"]),
});

const closeEventSchema = z.object({
    id: z.string(),
    date: z.string(),
    time: z.string(),
    quantitySold: z.number().optional().default(0),
    sellPrice: z.number().optional().default(0),
    result: z.number().optional().default(0),
    quantityChange: z.number().optional(),
    price: z.number().optional(),
    eventType: z.enum(["add", "reduce", "close"]).optional(),
    notes: z.string().optional(),
});

export const newTradeFormSchema = z.object({
    positionType: z.string().min(1, { message: "Position Type is required." }),
    openDate: z.string().min(1, { message: "Open date is required." }),
    openTime: z.string().default("12:30"),
    closeDate: z.string().optional(),
    closeTime: z.string().optional(),
    isActiveTrade: z.boolean().default(true),
    deposit: z
        .string()
        .optional()
        .refine((val) => {
            if (!val || val === "") return true;
            return /^[0-9]+(\.[0-9]+)?$/.test(val);
        }, {
            message: "Only positive numbers are allowed.",
        }),

    result: z
        .string()
        .optional()
        .refine((val) => {
            if (!val || val === "") return true; // Allow empty for optional field
            return /^-?[0-9]+(\.[0-9]+)?$/.test(val);
        }, {
            message: "Only numbers are allowed.",
        }),
    instrumentName: z.string().optional(),
    symbolName: z.string().min(1, { message: "Symbol name is required." }),
    entryPrice: z
        .string()
        .optional()
        .refine((val) => {
            if (!val || val === "") return true;
            return /^[0-9]+(\.[0-9]+)?$/.test(val) && Number(val) > 0;
        }, {
            message: "Entry price must be greater than 0.",
        }),
    totalCost: z
        .string()
        .optional()
        .refine((val) => {
            if (!val || val === "") return true;
            return /^[0-9]+(\.[0-9]+)?$/.test(val);
        }, {
            message: "Only positive numbers are allowed.",
        }),
    quantity: z
        .string()
        .optional()
        .refine((val) => {
            if (val == null || val === "") return true;
            const num = Number(val);
            return Number.isFinite(num) && num >= 0;
        }, {
            message: "Quantity cannot be negative.",
        }),
    sellPrice: z
        .string()
        .optional()
        .refine((val) => {
            if (!val || val === "") return true;
            return /^[0-9]+(\.[0-9]+)?$/.test(val) && Number(val) > 0;
        }, {
            message: "Exit price must be greater than 0.",
        }),
    quantitySold: z
        .string()
        .optional()
        .refine((val) => {
            if (val == null || val === "") return true;
            const num = Number(val);
            return Number.isFinite(num) && num > 0;
        }, {
            message: "Quantity sold must be greater than 0.",
        }),

    strategyName: z.string().optional(),
    strategyId: z.string().optional().nullable(),
    appliedOpenRules: z.array(ruleSchema).optional().default([]),
    appliedCloseRules: z.array(ruleSchema).optional().default([]),
    closeEvents: z.array(closeEventSchema).optional().default([]),
    openOtherDetails: z.record(z.string(), z.string()).optional().default({}),
    closeOtherDetails: z.record(z.string(), z.string()).optional().default({}),
    notes: z.string().optional(),
    rating: z
        .number()
        .max(5, { message: "Rating cannot be more than 5" })
        .default(0),
}).superRefine((data, ctx) => {
    const hasCloseDate = Boolean(data.closeDate && data.closeDate.trim() !== "");
    if (!hasCloseDate && data.isActiveTrade !== false) {
        const entryNum = Number(data.entryPrice);
        if (!data.entryPrice || data.entryPrice.trim() === "" || !Number.isFinite(entryNum) || entryNum <= 0) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["entryPrice"],
                message: "Entry price must be greater than 0.",
            });
        }
        const qtyNum = Number(data.quantity);
        if (!data.quantity || data.quantity.trim() === "" || !Number.isFinite(qtyNum) || qtyNum <= 0) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["quantity"],
                message: "Quantity must be greater than 0.",
            });
        }
    }
});

export const addCapitalFormSchema = z.object({
    capital: z
        .string()
        .min(1, { message: "Deposit is required." })
        .refine((val) => {
            const trimmed = val.trim();
            if (!/^[0-9]+(\.[0-9]+)?$/.test(trimmed)) return false;
            const num = Number(trimmed);
            return Number.isFinite(num) && num > 0;
        }, { message: "Only positive numbers are allowed." }),
});

export const adjustPositionSchema = z.object({
    adjustQty: z
        .string()
        .min(1, { message: "Quantity is required." })
        .refine((val) => {
            const num = Number(val);
            return Number.isFinite(num) && num !== 0;
        }, {
            message: "Enter a valid non-zero number.",
        }),
    adjustPrice: z
        .string()
        .min(1, { message: "Price is required." })
        .refine((val) => {
            return /^[0-9]+(\.[0-9]+)?$/.test(val) && Number(val) > 0;
        }, {
            message: "Price must be greater than 0.",
        }),
    adjustDate: z.string().min(1, { message: "Adjustment date is required." }),
    adjustTime: z.string().min(1, { message: "Adjustment time is required." }),
    eventType: z.enum(["add", "reduce", "close"]).optional(),
});
