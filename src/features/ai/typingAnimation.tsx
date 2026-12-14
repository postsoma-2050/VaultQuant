import React from "react";

function renderInlineBold(text: string): React.ReactNode {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    if (parts.length === 1) return text;
    return parts.map((part, idx) => {
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
            return (
                <strong key={idx} className="font-semibold text-zinc-900">
                    {part.slice(2, -2)}
                </strong>
            );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
}

const TypingTextAnimation = ({ items }: { items: string[] }) => {
    return (
        <div className="space-y-2.5">
            {items.map((rawItem, index) => {
                const item = rawItem.trim();
                if (!item) return null;

                if (item.startsWith("## ")) {
                    return (
                        <h3
                            key={`${index}-${item.slice(0, 24)}`}
                            className="pt-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 first:pt-0"
                        >
                            {item.slice(3).trim()}
                        </h3>
                    );
                }

                if (item.startsWith("- ")) {
                    return (
                        <div
                            key={`${index}-${item.slice(0, 24)}`}
                            className="flex items-start gap-2 pl-1 text-sm leading-relaxed text-zinc-700"
                        >
                            <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-400" />
                            <p className="min-w-0 flex-1">{renderInlineBold(item.slice(2).trim())}</p>
                        </div>
                    );
                }

                return (
                    <p
                        key={`${index}-${item.slice(0, 24)}`}
                        className="text-sm leading-relaxed text-zinc-700"
                    >
                        {renderInlineBold(item)}
                    </p>
                );
            })}
        </div>
    );
};

export default TypingTextAnimation;
