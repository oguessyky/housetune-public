"use client";
import { useEffect, useState } from "react";
import { AdminAccount } from "./AdminGate.tsx";
import { Helper } from "./Helper.tsx";
import { House, type Waiting } from "./House.tsx";
import { Import } from "./Import.tsx";
import { Keys } from "./Keys.tsx";
import { ask } from "./kept.ts";
import { LyricsPage } from "./LyricsPage.tsx";
import { ReportPage } from "./ReportPage.tsx";
import { Requests } from "./Requests.tsx";
import { People, type Around } from "./People.tsx";
import { Preparing } from "./Preparing.tsx";
import { Reports } from "./Reports.tsx";
import { useAdding } from "./useAdding.ts";
import { Videos } from "./Videos.tsx";

const LOOK = 60_000;
const Own = () => <div className="folds"><Preparing /><Helper /><Videos /><AdminAccount /><Keys /></div>;
/** Everything there is, for whoever runs this Housetune. */
export function AdminHouse() {
  const [waiting, setWaiting] = useState<Waiting>({});
  useEffect(() => {
    const look = () => { if (!document.hidden) void ask<Around>("/api/people").then((a) => { if (a) setWaiting({ "/people": a.waiting - a.reports, "/reports": a.reports }); }); };
    look();
    const again = setInterval(look, LOOK);
    return () => clearInterval(again);
  }, []);
  return <House only={{ Import, People, Reports, ReportPage, Requests, LyricsPage, useAdding, Own }} waiting={waiting} />;
}
