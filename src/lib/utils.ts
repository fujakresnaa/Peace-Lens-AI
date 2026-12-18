import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const SIDEBAR_COOKIE_NAME = "peacelens_sidebar";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
