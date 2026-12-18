import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import type { OnDestroy } from '@angular/core';
import gsap from 'gsap';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';

gsap.registerPlugin(MotionPathPlugin);

interface ChristmasAddToCartDetail {
  image: string;
  alt: string;
  originRect?: { top: number; left: number; width: number; height: number };
}

@Component({
  selector: 'z-christmas-effects',
  templateUrl: './christmas-effects.component.html',
  styleUrl: './christmas-effects.component.css',
})
export class ChristmasEffectsComponent implements OnDestroy {
  private overlay = viewChild<ElementRef<HTMLElement>>('overlay');
  private queue: ChristmasAddToCartDetail[] = [];
  private running = false;
  private destroyed = false;
  private timeline: gsap.core.Timeline | null = null;
  private readonly deliveryVoice = new Audio('/assets/christmas/speech-20261218-013710.mp3');
  private listener = (event: Event) => {
    this.playDeliveryVoice();
    if (!this.reducedMotion()) {
      this.enqueue((event as CustomEvent<ChristmasAddToCartDetail>).detail);
    }
  };

  readonly reducedMotion = signal(false);
  readonly flakes = Array.from({ length: 30 }, (_, index) => ({
    id: index,
    left: (index * 37 + 11) % 100,
    size: 7 + (index % 5) * 3,
    delay: -((index * 1.7) % 12),
    duration: 9 + (index % 7) * 1.4,
    drift: index % 2 === 0 ? 18 : -14,
  }));

  constructor() {
    this.reducedMotion.set(matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.deliveryVoice.preload = 'auto';
    window.addEventListener('zenith:add-to-cart', this.listener);
  }

  ngOnDestroy() {
    this.destroyed = true;
    window.removeEventListener('zenith:add-to-cart', this.listener);
    this.deliveryVoice.pause();
    this.timeline?.kill();
    this.queue = [];
  }

  private playDeliveryVoice() {
    this.deliveryVoice.pause();
    if (this.deliveryVoice.currentTime > 0) this.deliveryVoice.currentTime = 0;
    void this.deliveryVoice.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      console.error('Add-to-cart voice could not be played.', error);
    });
  }

  private enqueue(detail: ChristmasAddToCartDetail) {
    if (!detail?.image) return;
    this.queue.push(detail);
    if (!this.running) void this.playNext();
  }

  private async playNext() {
    const detail = this.queue.shift();
    if (!detail || this.destroyed) {
      this.running = false;
      return;
    }

    this.running = true;
    this.timeline?.kill();

    const overlay = this.overlay()?.nativeElement;
    if (!overlay) {
      this.running = false;
      void this.playNext();
      return;
    }

    const cart = document.querySelector<HTMLElement>('.bag-link');
    const cartRect = cart?.getBoundingClientRect();
    const targetLeft = cartRect ? cartRect.left + cartRect.width / 2 : window.innerWidth - 42;
    const targetTop = cartRect ? cartRect.top + cartRect.height / 2 : 50;
    const mobile = window.innerWidth < 700;
    const unitWidth = Math.min(mobile ? 160 : 230, window.innerWidth * 0.72);
    const unitHeight = unitWidth * 1.6;
    const travelDuration = mobile ? 4 : 4.4;
    const origin = detail.originRect ?? {
      top: window.innerHeight * 0.5,
      left: window.innerWidth * 0.5,
      width: 180,
      height: 56,
    };

    overlay.innerHTML = `
      <div class="santa-delivery-unit" aria-hidden="true">
        <div class="delivery-vehicle-motion">
          <div class="delivery-motion-trail"></div>
          <img class="delivery-sleigh" src="/assets/christmas/reindeer-team-climb-animated.svg" alt="" draggable="false" />
          <img class="cargo-logo" src="/assets/zenith-mark.png" alt="" draggable="false" />
          <img class="cargo-product" src="${this.escapeAttribute(detail.image)}" alt="${this.escapeAttribute(detail.alt)}" draggable="false" />
        </div>
      </div>
    `;

    const unit = overlay.querySelector<HTMLElement>('.santa-delivery-unit')!;
    const productImage = unit.querySelector<HTMLImageElement>('.cargo-product')!;
    const logoImage = unit.querySelector<HTMLImageElement>('.cargo-logo')!;
    const vehicleImage = unit.querySelector<HTMLImageElement>('.delivery-sleigh')!;
    try {
      await Promise.all([productImage.decode(), logoImage.decode(), vehicleImage.decode()]);
    } catch (error) {
      console.error('Christmas delivery artwork could not be loaded.', error);
      overlay.replaceChildren();
      this.running = false;
      void this.playNext();
      return;
    }

    if (this.destroyed) return;

    const startCenterX = origin.left + origin.width / 2;
    const startLeft = gsap.utils.clamp(
      8,
      window.innerWidth - unitWidth - 8,
      startCenterX - unitWidth / 2,
    );
    const startTop = gsap.utils.clamp(
      8,
      window.innerHeight - unitHeight - 8,
      origin.top - unitHeight - 14,
    );
    const vehicleScale = 0.94;
    const vehicleEndX = targetLeft - unitWidth / 2;
    const vehicleEndY = targetTop - unitHeight / 2;
    const travelX = targetLeft - (startLeft + unitWidth / 2);
    const travelY = targetTop - (startTop + unitHeight / 2);
    const travelLength = Math.hypot(travelX, travelY) || 1;
    const exitDistance = Math.hypot(window.innerWidth, window.innerHeight) + unitHeight;
    const exitX = targetLeft + (travelX / travelLength) * exitDistance - unitWidth / 2;
    const exitY = targetTop + (travelY / travelLength) * exitDistance - unitHeight / 2;
    const exitDuration = 2;
    const productFlightDuration = 0.45;
    const exitProgressAtDelivery = Math.pow(productFlightDuration / exitDuration, 3);
    const midX = startLeft + (vehicleEndX - startLeft) * 0.52;
    const midY = Math.max(8, Math.min(startTop, vehicleEndY) - (mobile ? 22 : 52));
    const motion = unit.querySelector<HTMLElement>('.delivery-vehicle-motion')!;
    gsap.set(unit, {
      left: 0,
      top: 0,
      x: startLeft,
      y: startTop,
      width: unitWidth,
      height: unitHeight,
      opacity: 0,
      scale: vehicleScale,
      transformOrigin: '50% 50%',
    });
    gsap.set(productImage, { transformOrigin: '50% 50%' });
    gsap.set(motion, { transformOrigin: '50% 80%' });
    gsap.set(overlay, { opacity: 1 });
    const productCenterX = Number.parseFloat(getComputedStyle(productImage).left) / unitWidth;
    const productCenterY = Number.parseFloat(getComputedStyle(productImage).top) / unitHeight;
    const exitShiftX = (exitX - vehicleEndX) * exitProgressAtDelivery;
    const exitShiftY = (exitY - vehicleEndY) * exitProgressAtDelivery;
    const productFlyX =
      (targetLeft -
        (vehicleEndX +
          unitWidth / 2 +
          (productCenterX - 0.5) * unitWidth * vehicleScale +
          exitShiftX)) /
      vehicleScale;
    const productFlyY =
      (targetTop -
        (vehicleEndY +
          unitHeight / 2 +
          (productCenterY - 0.5) * unitHeight * vehicleScale +
          exitShiftY)) /
      vehicleScale;

    this.timeline = gsap.timeline({
      defaults: { ease: 'power3.inOut' },
      onComplete: () => this.finishDelivery(overlay),
    });

    this.timeline
      .to(unit, { opacity: 1, duration: 0.3, ease: 'power2.out' })
      .to(
        unit,
        {
          motionPath: {
            path: [
              { x: startLeft, y: startTop },
              { x: midX, y: midY },
              { x: vehicleEndX, y: vehicleEndY },
            ],
            curviness: 1.3,
          },
          duration: travelDuration,
          ease: 'power3.inOut',
        },
        '<',
      )
      .to(
        motion,
        {
          y: -4,
          rotation: -0.65,
          duration: travelDuration / 8,
          yoyo: true,
          repeat: 7,
          ease: 'sine.inOut',
        },
        '<',
      )
      .addLabel('arrival', travelDuration)
      .to(
        productImage,
        {
          x: productFlyX,
          y: productFlyY,
          scale: 0.12,
          opacity: 0,
          duration: productFlightDuration,
          ease: 'power2.in',
        },
        'arrival',
      )
      .to(cart, { scale: 1.1, duration: 0.15, yoyo: true, repeat: 1 }, 'arrival')
      .to(
        unit,
        {
          motionPath: {
            path: [
              { x: vehicleEndX, y: vehicleEndY },
              { x: exitX, y: exitY },
            ],
          },
          duration: exitDuration,
          ease: 'power2.in',
        },
        'arrival',
      )
      .to(
        motion,
        {
          y: -4,
          rotation: -0.65,
          duration: exitDuration / 8,
          yoyo: true,
          repeat: 7,
          ease: 'sine.inOut',
        },
        'arrival',
      )
      .to(unit, { opacity: 0, duration: 0.24, ease: 'power2.in' }, '>-0.04');
  }

  private finishDelivery(overlay: HTMLElement) {
    gsap.set(overlay, { opacity: 0 });
    overlay.replaceChildren();
    this.running = false;
    window.setTimeout(() => void this.playNext(), 220);
  }

  private escapeAttribute(value: string) {
    return value.replace(
      /[&<>"']/g,
      (character) =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
    );
  }
}
