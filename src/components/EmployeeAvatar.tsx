"use client";

// Accessible Employee Avatar with Photo Delivery and Deterministic Initials Fallback
// Follows DESIGN.md palette and strict antislop R-22/R-23 (never stock or AI faces).
// Governing Rule: R-02 (no em dashes)

import { useState } from "react";

interface EmployeeAvatarProps {
  employeeId: string;
  name: string;
  photoPath?: string | null;
  photoUpdatedAt?: string | null;
  size?: "thumb" | "full" | "sm" | "md" | "lg" | "xl" | "card";
  className?: string;
  square?: boolean;
}

const PALETTE = [
  { bg: "bg-blue-800 dark:bg-blue-900", text: "text-blue-100" },
  { bg: "bg-emerald-800 dark:bg-emerald-900", text: "text-emerald-100" },
  { bg: "bg-amber-800 dark:bg-amber-900", text: "text-amber-100" },
  { bg: "bg-indigo-800 dark:bg-indigo-900", text: "text-indigo-100" },
  { bg: "bg-cyan-800 dark:bg-cyan-900", text: "text-cyan-100" },
  { bg: "bg-violet-800 dark:bg-violet-900", text: "text-violet-100" },
];

function getInitials(name: string): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getPaletteIndex(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % PALETTE.length;
}

export function EmployeeAvatar({
  employeeId,
  name,
  photoPath,
  photoUpdatedAt,
  size = "thumb",
  className = "",
  square = false,
}: EmployeeAvatarProps) {
  const [imgError, setImgError] = useState(false);

  const initials = getInitials(name);
  const colorScheme = PALETTE[getPaletteIndex(name + employeeId)];

  let sizeClasses = "w-10 h-10 text-xs";
  let photoSizeParam: "thumb" | "full" = "thumb";

  if (size === "card") {
    sizeClasses = "w-full aspect-[4/5] text-3xl sm:text-4xl";
    photoSizeParam = "full";
  } else if (square) {
    if (size === "sm") {
      sizeClasses = "w-8 h-10 text-[11px]";
    } else if (size === "md" || size === "thumb") {
      sizeClasses = "w-10 h-[50px] text-xs";
    } else if (size === "lg") {
      sizeClasses = "w-14 h-[70px] sm:w-16 sm:h-20 text-base";
      photoSizeParam = "full";
    } else if (size === "xl" || size === "full") {
      sizeClasses = "w-20 h-[100px] text-lg";
      photoSizeParam = "full";
    }
  } else {
    if (size === "sm") {
      sizeClasses = "w-8 h-8 text-[11px]";
    } else if (size === "md" || size === "thumb") {
      sizeClasses = "w-10 h-10 text-xs";
    } else if (size === "lg") {
      sizeClasses = "w-14 h-14 text-sm";
      photoSizeParam = "full";
    } else if (size === "xl" || size === "full") {
      sizeClasses = "w-16 h-16 text-base";
      photoSizeParam = "full";
    }
  }

  const shapeClass =
    size === "card"
      ? "w-full aspect-[4/5]"
      : square
      ? "rounded-md aspect-[4/5]"
      : "rounded-full aspect-square";

  if (photoPath && !imgError) {
    const timeParam = photoUpdatedAt ? `&t=${encodeURIComponent(photoUpdatedAt)}` : "";
    const photoUrl = `/api/employees/${employeeId}/photo?size=${photoSizeParam}${timeParam}`;

    return (
      <div
        className={`relative overflow-hidden flex-shrink-0 bg-slate-200 dark:bg-slate-800 ${shapeClass} ${sizeClasses} ${className}`}
      >
        <img
          src={photoUrl}
          alt={name}
          className="w-full h-full object-cover"
          onError={() => setImgError(true)}
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <div
      aria-label={`Inisial nama ${name}: ${initials}`}
      className={`flex items-center justify-center font-bold font-mono tracking-wider select-none flex-shrink-0 ${shapeClass} ${sizeClasses} ${colorScheme.bg} ${colorScheme.text} ${className}`}
    >
      <span>{initials}</span>
    </div>
  );
}
