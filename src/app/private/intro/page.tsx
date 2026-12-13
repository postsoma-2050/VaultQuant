"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import Image from "next/image";
import { Handshake, MessageCircle, Star } from "lucide-react";
import { completeOnboarding } from "@/server/actions/user";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { VaultQuantLogo } from "@/components/icons";

const STEPS = [
    {
        title: "Welcome to VaultQuant",
        body: "A quick tour of our main features. Let's get started!",
    },
    {
        title: "Step 1: Calendar",
        body: "See your trade history in a visual calendar.",
        image: "/intro/intro-calendar.svg",
    },
    {
        title: "Step 2: Add open and closed positions",
        body: "You can add open trades and close them later.",
        video: "/intro/intro-open-close-position.webm",
    },
    {
        title: "Step 3: Add a strategy",
        body: "Add your strategies so you can stay consistent.",
        image: "/intro/intro-strategies.png",
    },
    {
        title: "Step 4: Track how you follow your rules",
        body: "Attach a strategy to your trade and check off open/close rules.",
        image: "/intro/intro-trade-with-strategy.png",
    },
    {
        title: "Step 5: History page",
        body: "Switch between open and closed trades. Filter by instrument, column, and time. Edit or delete trades.",
        image: "/intro/intro-history.png",
    },
    {
        title: "Step 6: Journal page",
        body: "Journal your thoughts and insights.",
        image: "/intro/intro-journal.svg",
    },
    {
        title: "Step 7: Get your AI report",
        body: "Trading records are stored locally. Optional AI analysis sends trading context to your configured local or remote model provider; live quotes also use an external market-data service.",
        video: "/intro/intro-ai-report.webm",
    },
    {
        title: "Support & Feedback",
        body: "VaultQuant is an open-source desktop trading journal. Share feedback and feature requests through the project on GitHub.",
        last: true,
    },
];

export default function Page() {
    const router = useRouter();
    const [step, setStep] = useState(0);
    const [isFinishing, setIsFinishing] = useState(false);
    const total = STEPS.length;
    const isFirst = step === 0;
    const isLast = step === total - 1;

    const handleFinish = async () => {
        if (isFinishing) return;
        setIsFinishing(true);
        try {
            await completeOnboarding();
            router.push("/private/calendar");
        } catch {
            toast.error("Could not complete setup. Please try again.");
            setIsFinishing(false);
        }
    };

    // Optional: arrow-key navigation
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "ArrowRight" && !isLast) setStep((s) => Math.min(total - 1, s + 1));
            if (e.key === "ArrowLeft" && !isFirst) setStep((s) => Math.max(0, s - 1));
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [isFirst, isLast, total]);

    return (
        <div className="fixed inset-0 z-[9999] flex flex-col justify-between overflow-y-auto bg-white p-6 text-zinc-900 md:p-10">
            <div className="mx-auto flex w-full max-w-5xl shrink-0 items-center justify-between gap-4">
                <div className="flex items-center gap-2 font-semibold text-zinc-900">
                    <VaultQuantLogo size={24} />
                    <span>VaultQuant</span>
                </div>
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isFinishing}
                    onClick={() => void handleFinish()}
                    className="text-zinc-600 hover:text-zinc-900"
                >
                    Skip
                </Button>
            </div>

            <div className="mx-auto my-6 flex w-full max-w-5xl flex-1 flex-col justify-center gap-6">
                <section aria-live="polite" className="space-y-2">
                    <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
                        {STEPS[step].title}
                    </h1>
                    <p className="max-w-2xl text-sm leading-relaxed text-zinc-600">
                        {STEPS[step].body}
                    </p>
                </section>

                {STEPS[step].image && (
                    <div className="flex w-full items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 p-4">
                        <Image
                            src={STEPS[step].image}
                            alt={STEPS[step].title}
                            width={1200}
                            height={800}
                            className="max-h-[48vh] w-auto max-w-full rounded-md object-contain"
                        />
                    </div>
                )}

                {STEPS[step].video && (
                    <div className="flex w-full items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 p-4">
                        <video
                            src={STEPS[step].video}
                            width={1000}
                            height={700}
                            autoPlay
                            loop
                            muted
                            playsInline
                            className="max-h-[48vh] w-auto max-w-full rounded-md object-contain"
                        />
                    </div>
                )}

                {STEPS[step].last && (
                    <div className="grid w-full max-w-4xl grid-cols-1 gap-4 md:grid-cols-3">
                        <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white p-6">
                            <MessageCircle size={22} aria-hidden="true" />
                            <h2 className="text-lg font-semibold text-zinc-900">Feedback</h2>
                            <p className="text-sm text-zinc-600">
                                Share a bug report or feature request in the project&apos;s GitHub issues.
                            </p>
                            <a
                                href="https://github.com/postsoma-2050/VaultQuant/issues"
                                target="_blank"
                                rel="noreferrer"
                                className="mt-auto text-sm font-medium text-zinc-900 underline underline-offset-4"
                            >
                                Open issues
                            </a>
                        </div>
                        <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white p-6">
                            <Star size={22} aria-hidden="true" />
                            <h2 className="text-lg font-semibold text-zinc-900">GitHub</h2>
                            <p className="text-sm text-zinc-600">
                                Give us a star on GitHub — more stars help us prioritize and build new features.
                            </p>
                            <a
                                href="https://github.com/postsoma-2050/VaultQuant"
                                target="_blank"
                                rel="noreferrer"
                                className="mt-auto text-sm font-medium text-zinc-900 underline underline-offset-4"
                            >
                                View repository
                            </a>
                        </div>
                        <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white p-6">
                            <Handshake size={22} aria-hidden="true" />
                            <h2 className="text-lg font-semibold text-zinc-900">Collaboration</h2>
                            <p className="text-sm text-zinc-600">
                                Open to collaboration — create a GitHub issue to request a collab; we love working with passionate people.
                            </p>
                        </div>
                    </div>
                )}
            </div>

            <footer className="mx-auto flex w-full max-w-5xl shrink-0 flex-wrap items-center justify-between gap-4 border-t border-zinc-200 pt-4">
                <ol
                    className="flex items-center gap-2"
                    aria-label={`Step ${step + 1} of ${total}`}
                >
                    {Array.from({ length: total }).map((_, i) => {
                        const active = i === step;
                        return (
                            <li key={i} aria-current={active ? "step" : undefined}>
                                <span
                                    className={[
                                        "block h-1.5 rounded-full transition-all duration-300 ease-in-out",
                                        active ? "w-5 bg-zinc-900" : "w-1.5 bg-zinc-300",
                                    ].join(" ")}
                                />
                            </li>
                        );
                    })}
                </ol>

                <div className="flex items-center gap-2">
                    {!isFirst && (
                        <Button
                            type="button"
                            variant="outline"
                            disabled={isFinishing}
                            onClick={() => setStep((s) => Math.max(0, s - 1))}
                        >
                            Back
                        </Button>
                    )}
                    {!isLast ? (
                        <Button
                            type="button"
                            onClick={() => setStep((s) => Math.min(total - 1, s + 1))}
                        >
                            Next
                        </Button>
                    ) : (
                        <Button
                            type="button"
                            disabled={isFinishing}
                            onClick={() => void handleFinish()}
                        >
                            {isFinishing ? "Starting…" : "Start Journal"}
                        </Button>
                    )}
                </div>
            </footer>
        </div>
    );
}
