import type { MetadataRoute } from "next";
import { site } from "@/data/site";

export default function robots(): MetadataRoute.Robots {
  return { rules: site.official ? { userAgent: "*", allow: "/" } : { userAgent: "*", disallow: "/" } };
}
