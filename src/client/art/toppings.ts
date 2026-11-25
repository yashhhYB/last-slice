import type { ToppingKind } from '../../shared/level';
import { INK, type Ctx } from './draw';

/** A tiny stable wobble per topping, so they do not all look stamped. */
const jitter = (x: number, y: number): number => {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

export const drawTopping = (g: Ctx, kind: ToppingKind, x: number, y: number, scale = 1): void => {
  const j = jitter(x, y);
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.rotate((j - 0.5) * 1.2);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  switch (kind) {
    case 'cherry': {
      // Shadow, fruit, shine, stem.
      g.beginPath();
      g.ellipse(1.5, 2.5, 8.5, 7.5, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(80, 10, 10, 0.35)';
      g.fill();
      const body = g.createRadialGradient(-3, -3, 1, 0, 0, 9);
      body.addColorStop(0, '#ff6b72');
      body.addColorStop(0.55, '#d81e35');
      body.addColorStop(1, '#8e0f22');
      g.beginPath();
      g.arc(0, 0, 8.2, 0, Math.PI * 2);
      g.fillStyle = body;
      g.fill();
      g.lineWidth = 2.2;
      g.strokeStyle = INK;
      g.stroke();
      g.beginPath();
      g.ellipse(-3, -3.4, 2.6, 1.6, -0.6, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255, 255, 255, 0.85)';
      g.fill();
      g.beginPath();
      g.moveTo(1, -7.5);
      g.quadraticCurveTo(4, -15, 10, -16);
      g.lineWidth = 3.6;
      g.strokeStyle = INK;
      g.stroke();
      g.lineWidth = 1.8;
      g.strokeStyle = '#5f8f2f';
      g.stroke();
      break;
    }
    case 'almond': {
      const shape = () => {
        g.beginPath();
        g.moveTo(0, -9.5);
        g.bezierCurveTo(6.5, -6, 6.5, 6, 0, 9);
        g.bezierCurveTo(-6.5, 6, -6.5, -6, 0, -9.5);
        g.closePath();
      };
      g.save();
      g.translate(1.2, 1.8);
      shape();
      g.fillStyle = 'rgba(60, 30, 10, 0.3)';
      g.fill();
      g.restore();
      shape();
      const nut = g.createLinearGradient(-5, -8, 5, 8);
      nut.addColorStop(0, '#f2d3a2');
      nut.addColorStop(1, '#c48d52');
      g.fillStyle = nut;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = INK;
      g.stroke();
      g.beginPath();
      g.moveTo(0, -6);
      g.quadraticCurveTo(1.6, 0, 0, 6);
      g.lineWidth = 1;
      g.strokeStyle = 'rgba(110, 60, 20, 0.6)';
      g.stroke();
      break;
    }
    case 'pepperoni': {
      g.beginPath();
      g.arc(1.2, 1.8, 12.5, 0, Math.PI * 2);
      g.fillStyle = 'rgba(90, 20, 10, 0.3)';
      g.fill();
      const disc = g.createRadialGradient(-3, -3, 2, 0, 0, 12.5);
      disc.addColorStop(0, '#e2553e');
      disc.addColorStop(1, '#a8261c');
      g.beginPath();
      g.arc(0, 0, 12, 0, Math.PI * 2);
      g.fillStyle = disc;
      g.fill();
      g.lineWidth = 2.2;
      g.strokeStyle = INK;
      g.stroke();
      for (let i = 0; i < 6; i++) {
        const a = i * 1.7 + j * 6;
        const r = 3 + ((i * 37) % 7);
        g.beginPath();
        g.arc(Math.cos(a) * r, Math.sin(a) * r, 1.3 + (i % 2) * 0.5, 0, Math.PI * 2);
        g.fillStyle = 'rgba(255, 210, 180, 0.65)';
        g.fill();
      }
      g.beginPath();
      g.arc(0, 0, 9, Math.PI * 1.1, Math.PI * 1.5);
      g.lineWidth = 1.6;
      g.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      g.stroke();
      break;
    }
    case 'olive': {
      g.beginPath();
      g.arc(1, 1.5, 7.5, 0, Math.PI * 2);
      g.fillStyle = 'rgba(0, 0, 0, 0.25)';
      g.fill();
      g.beginPath();
      g.arc(0, 0, 6.8, 0, Math.PI * 2);
      g.arc(0, 0, 2.8, 0, Math.PI * 2, true);
      g.fillStyle = '#2c2a2e';
      g.fill('evenodd');
      g.lineWidth = 1.8;
      g.strokeStyle = INK;
      g.beginPath();
      g.arc(0, 0, 6.8, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(0, 0, 2.8, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(0, 0, 4.9, Math.PI * 1.1, Math.PI * 1.55);
      g.lineWidth = 1.4;
      g.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      g.stroke();
      break;
    }
    case 'seed': {
      g.beginPath();
      g.moveTo(0, -5.5);
      g.bezierCurveTo(3.6, -2, 3.2, 4, 0, 5);
      g.bezierCurveTo(-3.2, 4, -3.6, -2, 0, -5.5);
      g.closePath();
      g.fillStyle = '#1f1612';
      g.fill();
      g.lineWidth = 1.2;
      g.strokeStyle = INK;
      g.stroke();
      g.beginPath();
      g.ellipse(-1, -1.6, 0.9, 1.6, 0.2, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255, 255, 255, 0.55)';
      g.fill();
      break;
    }
    case 'hole': {
      g.rotate(-(j - 0.5) * 1.2);
      g.beginPath();
      g.ellipse(0, 0, 10.5, 8.5, 0, 0, Math.PI * 2);
      g.fillStyle = '#d99a1f';
      g.fill();
      g.lineWidth = 1.8;
      g.strokeStyle = 'rgba(59, 33, 16, 0.8)';
      g.stroke();
      // The far wall of the hole catches light; the near wall is in shadow.
      g.beginPath();
      g.ellipse(0, 2.2, 8.6, 6, 0, 0, Math.PI * 2);
      g.fillStyle = '#b97814';
      g.fill();
      g.beginPath();
      g.ellipse(0, -5.5, 6, 2, 0, 0, Math.PI);
      g.fillStyle = 'rgba(255, 236, 160, 0.55)';
      g.fill();
      break;
    }
  }
  g.restore();
};
