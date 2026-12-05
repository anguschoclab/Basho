// Reusable clickable name component for rikishi, stable, and oyakata names
import { use } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { RikishiLink } from "@/components/shared/RikishiEntityLink";
import { GameContext } from "@/state/game/gameContextInstance";

/** Type representing name type. */
type NameType = "rikishi" | "stable" | "oyakata";

/** Defines the structure for clickable name props. */
interface ClickableNameProps {
  type: NameType;
  id: string;
  name: string;
  className?: string;
  children?: React.ReactNode;
}

const routeMap: Record<Exclude<NameType, "oyakata">, string> = {
  rikishi: "/rikishi",
  stable: "/stable",
};

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

function sanitizeId(id: string): string {
  if (!id) return "";
  return SAFE_ID_PATTERN.test(id) ? id : "";
}

/**
 * A reusable component for clickable links to rikishi, stables, and oyakata profiles.
 *
 * @param props - Component properties
 * @param props.type - The type of entity (rikishi, stable, or oyakata)
 * @param props.id - The unique identifier for the entity
 * @param props.name - The display name of the entity
 * @param props.className - Optional CSS classes for styling
 * @param props.children - Optional children to render instead of the name
 */
export function ClickableName({ type, id, name, className, children }: ClickableNameProps) {
  const ctx = use(GameContext);
  const safeId = sanitizeId(id);

  // Oyakata mentions deep-link to /oyakata/$id — but only when the elder
  // actually exists in the loaded world (mention tokens in generated text can
  // reference elders absent from the registry); unresolved or unsafe IDs
  // render as plain text rather than a dead link.
  if (type === "oyakata") {
    const inWorld = !!safeId && !!ctx?.state?.world?.oyakata?.get(id);
    if (!inWorld) {
      return <span className={className}>{children ?? name}</span>;
    }
    return (
      <Link
        to="/oyakata/$oyakataId"
        params={{ oyakataId: safeId }}
        className={cn(
          "cursor-pointer hover:text-primary hover:underline underline-offset-2 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 rounded-xs",
          className
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {children ?? name}
      </Link>
    );
  }

  // Same dead-link honesty as the oyakata branch: an unsafe or empty id
  // renders plain text rather than a href to a bare "/rikishi/" dead end.
  if (!safeId) {
    return <span className={className}>{children ?? name}</span>;
  }

  // The rikishi path delegates to the shared real-anchor primitive so every
  // consumer inherits the accessible-anchor behavior in one place.
  if (type === "rikishi") {
    return (
      <RikishiLink id={safeId} name={name} className={className}>
        {children}
      </RikishiLink>
    );
  }

  const to = `${routeMap[type]}/${safeId}`;

  return (
    <Link
      to={to}
      className={cn(
        "cursor-pointer hover:text-primary hover:underline underline-offset-2 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 rounded-xs",
        className
      )}
      onClick={(e) => e.stopPropagation()}
    >
      {children ?? name}
    </Link>
  );
}

// Convenience components for specific types

/**
 * A convenience component for clickable rikishi names.
 *
 * @param props - Component properties
 * @param props.id - The unique identifier for the rikishi
 * @param props.name - The display name of the rikishi
 * @param props.className - Optional CSS classes for styling
 * @param props.children - Optional children to render instead of the name
 */
export function RikishiName({ id, name, className, children }: Omit<ClickableNameProps, "type">) {
  return (
    <ClickableName type="rikishi" id={id} name={name} className={className}>
      {children}
    </ClickableName>
  );
}

/**
 * A convenience component for clickable stable names.
 *
 * @param props - Component properties
 * @param props.id - The unique identifier for the stable
 * @param props.name - The display name of the stable
 * @param props.className - Optional CSS classes for styling
 * @param props.children - Optional children to render instead of the name
 */
export function StableName({ id, name, className, children }: Omit<ClickableNameProps, "type">) {
  return (
    <ClickableName type="stable" id={id} name={name} className={className}>
      {children}
    </ClickableName>
  );
}

/**
 * A convenience component for clickable oyakata names.
 *
 * Links to the elder's dedicated profile (/oyakata/$id) when the elder exists
 * in the loaded world; renders plain text otherwise so generated mention text
 * never produces a dead link.
 *
 * @param props - Component properties
 * @param props.id - The unique identifier for the oyakata
 * @param props.name - The display name of the oyakata
 * @param props.className - Optional CSS classes for styling
 * @param props.children - Optional children to render instead of the name
 */
export function OyakataName({ id, name, className, children }: Omit<ClickableNameProps, "type">) {
  return (
    <ClickableName type="oyakata" id={id} name={name} className={className}>
      {children}
    </ClickableName>
  );
}
