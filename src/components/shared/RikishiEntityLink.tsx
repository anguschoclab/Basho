/**
 * RikishiEntityLink.tsx
 * =====================
 * Real-anchor rikishi entity links — the accessible successor to click-only
 * div patterns. Every variant renders a genuine keyboard-focusable `<a>` (via
 * the router Link) with a real href, or unlinked content when the id is unsafe
 * or absent — never a dead link, never a click-only div.
 *
 * ID safety: only [A-Za-z0-9_-] ids link. Path traversal, javascript: URIs,
 * unicode names mistakenly passed as ids, and empty strings render plain.
 */

import React from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { SumoAvatar, type SumoAvatarProps } from "@/components/avatar/SumoAvatar";

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

function safeRikishiId(id: string | null | undefined): string | null {
  return id && SAFE_ID_PATTERN.test(id) ? id : null;
}

const LINK_FOCUS_CLASSES =
  "cursor-pointer hover:text-primary hover:underline underline-offset-2 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 rounded-xs";

const stopPropagation = (e: React.MouseEvent) => e.stopPropagation();

type RikishiAvatarProps = Omit<SumoAvatarProps, "className" | "fallback" | "size">;

interface RikishiLinkProps {
  id?: string | null;
  name: string;
  className?: string;
  children?: React.ReactNode;
}

/** Text link to a rikishi profile — a real anchor, never a click-only element. */
export function RikishiLink({ id, name, className, children }: RikishiLinkProps) {
  const safeId = safeRikishiId(id);
  if (!safeId) {
    return <span className={className}>{children ?? name}</span>;
  }
  return (
    <Link
      to="/rikishi/$rikishiId"
      params={{ rikishiId: safeId }}
      className={cn(LINK_FOCUS_CLASSES, className)}
      onClick={stopPropagation}
    >
      {children ?? name}
    </Link>
  );
}

interface RikishiAvatarLinkProps extends RikishiAvatarProps {
  id?: string | null;
  name: string;
  fallback?: string;
  size?: SumoAvatarProps["size"];
  avatarClassName?: string;
  className?: string;
}

/** Avatar wrapped in a profile anchor, aria-labeled for screen readers. */
export function RikishiAvatarLink({
  id,
  name,
  fallback,
  size = "md",
  avatarClassName,
  className,
  ...avatarProps
}: RikishiAvatarLinkProps) {
  const safeId = safeRikishiId(id);
  const avatarNode = (
    <SumoAvatar
      {...avatarProps}
      size={size}
      fallback={fallback ?? name}
      className={avatarClassName}
    />
  );
  if (!safeId) {
    return avatarNode;
  }
  return (
    <Link
      to="/rikishi/$rikishiId"
      params={{ rikishiId: safeId }}
      aria-label={`View ${name} profile`}
      className={cn(
        "inline-block rounded-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
        className
      )}
      onClick={stopPropagation}
    >
      {avatarNode}
    </Link>
  );
}

interface RikishiIdentityLinkProps extends RikishiAvatarProps {
  id?: string | null;
  name: string;
  fallback?: string;
  size?: SumoAvatarProps["size"];
  avatarClassName?: string;
  nameClassName?: string;
  className?: string;
  children?: React.ReactNode;
}

/** Avatar + shikona adjacent inside ONE shared anchor — a single tab stop. */
export function RikishiIdentityLink({
  id,
  name,
  fallback,
  size = "xs",
  avatarClassName,
  nameClassName,
  className,
  children,
  ...avatarProps
}: RikishiIdentityLinkProps) {
  const safeId = safeRikishiId(id);
  const inner = (
    <>
      <SumoAvatar
        {...avatarProps}
        size={size}
        fallback={fallback ?? name}
        className={avatarClassName}
      />
      <span className={cn("truncate", nameClassName)}>{children ?? name}</span>
    </>
  );
  if (!safeId) {
    return (
      <span className={cn("inline-flex items-center gap-1.5 min-w-0", className)}>{inner}</span>
    );
  }
  return (
    <Link
      to="/rikishi/$rikishiId"
      params={{ rikishiId: safeId }}
      className={cn("inline-flex items-center gap-1.5 min-w-0", LINK_FOCUS_CLASSES, className)}
      onClick={stopPropagation}
    >
      {inner}
    </Link>
  );
}
