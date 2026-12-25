"use client";
import { Adrift } from "../components/Adrift.tsx";

/** For a page that broke, on both sides. */
export default function Broken({ retry }: { error: unknown; retry: () => void }) {
  return <Adrift why="broken" onRetry={retry} />;
}
