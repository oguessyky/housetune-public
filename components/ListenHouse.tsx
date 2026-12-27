"use client";
import { Account } from "./Account.tsx";
import { Ask } from "./Ask.tsx";
import { House } from "./House.tsx";
import { LyricsPage } from "./LyricsPage.tsx";

/** The side of the people who were invited. Nothing of the admin's is named here, so it is not sent to them. */
export const ListenHouse = () => <House only={{ Ask, LyricsPage, Own: Account }} waiting={{}} />;
