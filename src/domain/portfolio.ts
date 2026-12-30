import type { z } from "astro/zod";
import type { portfolioSchema } from "../content.config";

export type PortfolioContent = z.infer<typeof portfolioSchema>;
export type PortfolioLocale = PortfolioContent["locale"];
export type WorkTile = PortfolioContent["work"]["items"][number];
export type ShardItem = PortfolioContent["shards"][number];

export interface PortfolioRepository {
  getByLocale(locale: PortfolioLocale): Promise<PortfolioContent>;
}
