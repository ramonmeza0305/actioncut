/**
 * Generates a realistic simulated sports pitch video stream (soccer/futsal)
 * with alternating high-intensity action plays and calm dead-ball pauses.
 * Useful when testing without a physical webcam or indoors.
 */

interface SimPlayer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  team: 'A' | 'B';
  num: number;
}

export class SportsFieldSimulator {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private stream: MediaStream | null = null;
  private startTime = 0;
  private players: SimPlayer[] = [];
  private ball = { x: 480, y: 270, vx: 0, vy: 0 };

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 960;
    this.canvas.height = 540;
    const context = this.canvas.getContext('2d');
    if (!context) {
      throw new Error('No se pudo inicializar el simulador deportivo.');
    }
    this.ctx = context;
    this.initEntities();
  }

  private initEntities(): void {
    this.players = [];
    for (let i = 0; i < 6; i++) {
      this.players.push({
        x: 200 + i * 95,
        y: 160 + (i % 2) * 190,
        vx: 0,
        vy: 0,
        team: 'A',
        num: i + 2,
      });
      this.players.push({
        x: 240 + i * 95,
        y: 200 + ((i + 1) % 2) * 170,
        vx: 0,
        vy: 0,
        team: 'B',
        num: i + 4,
      });
    }
  }

  public start(): MediaStream {
    if (this.stream) return this.stream;
    this.startTime = performance.now();
    this.drawLoop();
    this.stream = this.canvas.captureStream(30);
    return this.stream;
  }

  public stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }

  private drawLoop = (): void => {
    const elapsedSec = (performance.now() - this.startTime) / 1000;
    // Cycle every 10 seconds: 0-3.5s calm pause, 3.5-8.0s intense play, 8.0-10.0s calm reset
    const cycle = elapsedSec % 10;
    const isActionBurst = cycle >= 3.2 && cycle <= 8.2;

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // Pitch turf
    ctx.fillStyle = '#183C26';
    ctx.fillRect(0, 0, w, h);

    // Alternating turf stripes
    ctx.fillStyle = '#1C452C';
    for (let i = 0; i < 8; i += 2) {
      ctx.fillRect((w / 8) * i, 0, w / 8, h);
    }

    // Pitch lines
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 36, w - 72, h - 72);

    // Center line & circle
    ctx.beginPath();
    ctx.moveTo(w / 2, 36);
    ctx.lineTo(w / 2, h - 36);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 72, 0, Math.PI * 2);
    ctx.stroke();

    // Penalty boxes
    ctx.strokeRect(36, h / 2 - 110, 110, 220);
    ctx.strokeRect(w - 146, h / 2 - 110, 110, 220);

    // Update entities
    if (isActionBurst) {
      const speedScale = 1 + Math.sin(elapsedSec * 4) * 0.4;
      this.ball.x += Math.cos(elapsedSec * 2.8) * 9 * speedScale;
      this.ball.y += Math.sin(elapsedSec * 3.7) * 6.5 * speedScale;
      this.ball.x = Math.max(70, Math.min(w - 70, this.ball.x));
      this.ball.y = Math.max(70, Math.min(h - 70, this.ball.y));

      this.players.forEach((p, idx) => {
        const angle = elapsedSec * (1.7 + (idx % 3) * 0.5) + idx * 1.1;
        const targetX =
          p.team === 'A'
            ? this.ball.x - 45 + Math.cos(angle) * 140
            : this.ball.x + 45 + Math.sin(angle) * 140;
        const targetY = this.ball.y + Math.sin(angle * 1.4) * 110;
        p.x += (Math.max(60, Math.min(w - 60, targetX)) - p.x) * 0.08;
        p.y += (Math.max(60, Math.min(h - 60, targetY)) - p.y) * 0.08;
      });
    } else {
      // Dead ball / calm moment: minimal movement so motion detector marks idle
      this.players.forEach((p, idx) => {
        p.x += Math.sin(elapsedSec * 0.4 + idx) * 0.08;
        p.y += Math.cos(elapsedSec * 0.4 + idx) * 0.08;
      });
    }

    // Draw players
    for (const p of this.players) {
      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 13, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Jersey circle
      ctx.fillStyle = p.team === 'A' ? '#C4FF2E' : '#F43F5E';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#090B0E';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = p.team === 'A' ? '#090B0E' : '#FFFFFF';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), p.x, p.y + 1);
    }

    // Draw ball
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(this.ball.x + 2, this.ball.y + 9, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(this.ball.x, this.ball.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#090B0E';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Subtle HUD watermark inside simulated stream indicating burst/idle phase
    ctx.fillStyle = 'rgba(9, 11, 14, 0.72)';
    ctx.fillRect(16, 16, 220, 30);
    ctx.fillStyle = isActionBurst ? '#C4FF2E' : '#94A3B8';
    ctx.font = '600 13px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      isActionBurst ? 'SIMULADOR: JUGADA ACTIVA' : 'SIMULADOR: PAUSA SIN ACCION',
      26,
      31
    );

    this.rafId = requestAnimationFrame(this.drawLoop);
  };
}
