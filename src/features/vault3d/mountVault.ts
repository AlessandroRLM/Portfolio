import type {
  VaultControllerHandle,
  VaultShardInput,
  VaultShell,
  VaultThemeMode,
} from "../../domain/vault";
import { GltfVaultShell } from "./gltfVaultShell";
import { CanvasPointerDriver, ScrollVaultProgressDriver } from "./inputDrivers";
import { VAULT_PALETTES } from "./palette";
import { VaultSceneController } from "./vaultController";
import { ObsidianVaultShell } from "./vaultShell";

const VAULT_MODEL_URL = "/Portfolio/models/obsidian-vault.glb";

function isShardItem(value: unknown): value is VaultShardInput {
  if (typeof value !== "object" || value === null) return false;
  const id = Reflect.get(value, "id");
  const label = Reflect.get(value, "label");
  const detail = Reflect.get(value, "detail");
  return (
    typeof id === "string" &&
    id.length > 0 &&
    typeof label === "string" &&
    label.length > 0 &&
    typeof detail === "string"
  );
}

function parseShardsFromElement(
  scriptEl: Element | null,
): readonly VaultShardInput[] {
  if (!scriptEl?.textContent) return [];
  try {
    const parsed: unknown = JSON.parse(scriptEl.textContent);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isShardItem);
  } catch {
    return [];
  }
}

function readCurrentTheme(): VaultThemeMode {
  return document.documentElement.getAttribute("data-theme") === "light"
    ? "light"
    : "dark";
}

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

async function resolveVaultShell(
  theme: VaultThemeMode,
): Promise<VaultShell> {
  const palette = VAULT_PALETTES[theme];
  try {
    return await GltfVaultShell.load({ url: VAULT_MODEL_URL, palette });
  } catch {
    return new ObsidianVaultShell({ palette });
  }
}

export async function mountObsidianVault(): Promise<VaultControllerHandle | null> {
  const stage = document.getElementById("vaultStage");
  if (!(stage instanceof HTMLElement)) return null;

  const shardDataEl = document.getElementById("vaultShardsData");
  const shards = parseShardsFromElement(shardDataEl);

  if (!supportsWebGL()) {
    stage.classList.add("is-fallback");
    return null;
  }

  const initialTheme = readCurrentTheme();
  const shell = await resolveVaultShell(initialTheme);

  const heroSection = stage.closest("section");
  const progressSource = new ScrollVaultProgressDriver({
    section: heroSection instanceof HTMLElement ? heroSection : null,
  });
  const pointerSource = new CanvasPointerDriver({ target: stage });
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  let controller: VaultControllerHandle;
  try {
    controller = new VaultSceneController({
      container: stage,
      shell,
      shards,
      initialTheme,
      progressSource,
      pointerSource,
      reducedMotion,
    });
  } catch {
    shell.dispose();
    progressSource.dispose();
    pointerSource.dispose();
    stage.classList.add("is-fallback");
    return null;
  }

  stage.classList.add("is-ready");

  const inspectBtn = document.getElementById("vaultInspectBtn");
  if (inspectBtn instanceof HTMLButtonElement) {
    const openLabel = inspectBtn.dataset.openLabel ?? "Inspect inside";
    const closeLabel = inspectBtn.dataset.closeLabel ?? "Close vault";
    const labelSpan = inspectBtn.querySelector<HTMLElement>(
      "[data-inspect-label]",
    );

    inspectBtn.addEventListener("click", () => {
      const inspecting = controller.toggleInspect();
      inspectBtn.setAttribute("aria-pressed", String(inspecting));
      if (labelSpan) {
        labelSpan.textContent = inspecting ? closeLabel : openLabel;
      }
    });
  }

  const onThemeChange = (event: Event): void => {
    if (
      event instanceof CustomEvent &&
      (event.detail === "dark" || event.detail === "light")
    ) {
      controller.setTheme(event.detail);
    }
  };
  document.addEventListener("portfolio:theme-change", onThemeChange);

  window.addEventListener(
    "pagehide",
    () => {
      document.removeEventListener("portfolio:theme-change", onThemeChange);
      controller.dispose();
    },
    { once: true },
  );

  return controller;
}
