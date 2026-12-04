import type { VisibilityBand } from "@/engine/types/talent";

export function poolLabel(pool: string) {
  switch (pool) {
    case "high_school":
      return "High School";
    case "university":
      return "University";
    case "foreign":
      return "Foreign";
    default:
      return pool;
  }
}

export function visibilityLabel(v: VisibilityBand) {
  switch (v) {
    case "public":
      return "Public Record";
    case "rumored":
      return "Rumored Talent";
    case "obscure":
      return "Deep Prospect";
    case "hidden":
      return "Hidden Potential";
    default:
      return v;
  }
}
