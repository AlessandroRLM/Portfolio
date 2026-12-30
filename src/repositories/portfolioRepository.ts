import { getEntry } from "astro:content";
import type {
  PortfolioContent,
  PortfolioLocale,
  PortfolioRepository,
} from "../domain/portfolio";

class AstroContentPortfolioRepository implements PortfolioRepository {
  async getByLocale(locale: PortfolioLocale): Promise<PortfolioContent> {
    const entry = await getEntry("portfolio", locale);
    if (!entry) {
      throw new Error(`Missing portfolio content entry for locale "${locale}"`);
    }
    return entry.data;
  }
}

export const portfolioRepository: PortfolioRepository =
  new AstroContentPortfolioRepository();
