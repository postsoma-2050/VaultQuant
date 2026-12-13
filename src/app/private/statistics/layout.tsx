import Filtering from "@/components/Filtering";
import { ReactNode } from "react";

export default function StatisticsLayout({
    children,
}: {
    children: ReactNode;
}) {
    return (
        <div className="flex min-h-full flex-col">
            <Filtering isStatisticsPage={true} />
            <section className="min-w-0 flex-1">{children}</section>
        </div>
    );
}
