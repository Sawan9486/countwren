import type { Metadata } from "next";
import { S03Screen } from "@/components/styleguide/s03-screen";
import marks from "@/lib/samples/marks.json";
import sample from "../../../../scripts/samples/data/S03.json";

export const metadata: Metadata = {
  title: "Main screen",
  robots: { index: false, follow: false },
};

export default function ScreenPage() {
  return <S03Screen marks={marks.S03} lines={sample.extraction.line_items} />;
}
