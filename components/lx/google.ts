"use client";
import { createContext, useContext } from "react";

/** Opens the Google Calendar connection dialog the layout owns. */
export const GoogleDialogContext = createContext<() => void>(() => {});
export const useOpenGoogle = () => useContext(GoogleDialogContext);
