import type {
  VaultPointerSource,
  VaultPointerState,
  VaultProgressSource,
} from "../../domain/vault";

export class ScrollVaultProgressDriver implements VaultProgressSource {
  private readonly section: HTMLElement | null;
  private scrollProgress = 0;
  private manualOpen = false;
  private readonly handleScroll: () => void;

  constructor(options: { readonly section: HTMLElement | null }) {
    this.section = options.section;
    this.handleScroll = () => {
      if (!this.section) {
        this.scrollProgress = Math.min(Math.max(window.scrollY / 420, 0), 1);
        return;
      }

      const rect = this.section.getBoundingClientRect();
      const stickyTop = this.section.offsetTop;
      const stickyTravel =
        this.section.offsetHeight - Math.max(window.innerHeight - stickyTop, 320);

      if (stickyTravel > 80) {
        // Pin hero during runway: open 0 -> 100% over first 80% of sticky travel,
        // holding the fully open vault + circuits in view for the final 20% beat.
        const scrolled = Math.max(stickyTop - rect.top, 0);
        const openSpan = Math.max(stickyTravel * 0.8, 1);
        this.scrollProgress = Math.min(Math.max(scrolled / openSpan, 0), 1);
        return;
      }

      // Reduced-motion or short-viewport fallback
      const fallbackSpan = Math.max(this.section.offsetHeight * 0.62, 300);
      this.scrollProgress = Math.min(
        Math.max(window.scrollY / fallbackSpan, 0),
        1,
      );
    };

    this.handleScroll();
    window.addEventListener("scroll", this.handleScroll, { passive: true });
    window.addEventListener("resize", this.handleScroll, { passive: true });
  }

  getProgress(): number {
    return this.manualOpen ? 1 : this.scrollProgress;
  }

  setManualOpen(isOpen: boolean): void {
    this.manualOpen = isOpen;
  }

  isManualOpen(): boolean {
    return this.manualOpen;
  }

  dispose(): void {
    window.removeEventListener("scroll", this.handleScroll);
    window.removeEventListener("resize", this.handleScroll);
  }
}

export class CanvasPointerDriver implements VaultPointerSource {
  private readonly target: HTMLElement;
  private x = 0;
  private y = 0;
  private dragYaw = 0;
  private dragPitch = 0;
  private isDragging = false;
  private lastClientX = 0;
  private lastClientY = 0;

  private readonly onPointerMove: (event: PointerEvent) => void;
  private readonly onPointerDown: (event: PointerEvent) => void;
  private readonly onPointerUp: () => void;
  private readonly onPointerLeave: () => void;

  constructor(options: { readonly target: HTMLElement }) {
    this.target = options.target;

    this.onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      this.isDragging = true;
      this.lastClientX = event.clientX;
      this.lastClientY = event.clientY;
      this.target.classList.add("is-dragging");
    };

    this.onPointerMove = (event: PointerEvent) => {
      const rect = this.target.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      }

      if (this.isDragging) {
        const dx = event.clientX - this.lastClientX;
        const dy = event.clientY - this.lastClientY;
        this.lastClientX = event.clientX;
        this.lastClientY = event.clientY;
        this.dragYaw = Math.max(-1.35, Math.min(1.35, this.dragYaw + dx * 0.009));
        this.dragPitch = Math.max(
          -0.65,
          Math.min(0.65, this.dragPitch + dy * 0.007),
        );
      }
    };

    this.onPointerUp = () => {
      this.isDragging = false;
      this.target.classList.remove("is-dragging");
    };

    this.onPointerLeave = () => {
      this.isDragging = false;
      this.x = 0;
      this.y = 0;
      this.target.classList.remove("is-dragging");
    };

    this.target.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove, { passive: true });
    window.addEventListener("pointerup", this.onPointerUp);
    this.target.addEventListener("pointerleave", this.onPointerLeave);
  }

  getState(): VaultPointerState {
    return {
      x: this.x,
      y: this.y,
      dragYaw: this.dragYaw,
      dragPitch: this.dragPitch,
    };
  }

  dispose(): void {
    this.target.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.target.removeEventListener("pointerleave", this.onPointerLeave);
  }
}
