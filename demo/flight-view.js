// flight-view.js - a small picture of what the flight controls are doing (canvas, no text on it):
//   - the horizon tilts with roll and moves with pitch (pull back: the nose rises, the horizon drops)
//   - the marker on the bottom line slides with the rudder
//   - the bars on each side fill with the left / right wheel brakes
//   - the small ring in the top-right corner shows where the pilot is looking (right stick)
// The numbers are shown beside it in plain HTML.
export function createFlightView(canvas) {
  const ctx = canvas.getContext('2d');
  return {
    draw(o) {
      const W = canvas.width, H = canvas.height, cx = W / 2, cy = H / 2;
      ctx.save();
      ctx.clearRect(0, 0, W, H);
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
      ctx.translate(cx, cy);
      ctx.rotate(-(o.roll || 0) * (Math.PI / 4));
      const shift = (o.pitch || 0) * H * 0.3 + (o.trim?.elevator || 0) * H * 0.05;
      ctx.fillStyle = '#3d7fc4'; ctx.fillRect(-W, -2 * H + shift, 2 * W, 2 * H);
      ctx.fillStyle = '#7a5a34'; ctx.fillRect(-W, shift, 2 * W, 2 * H);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-W, shift); ctx.lineTo(W, shift); ctx.stroke();
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      for (const k of [-2, -1, 1, 2]) { const y = shift - k * H * 0.12; ctx.beginPath(); ctx.moveTo(-18 - Math.abs(k) * 6, y); ctx.lineTo(18 + Math.abs(k) * 6, y); ctx.stroke(); }
      ctx.restore();
      // the airplane symbol (fixed)
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 60, cy); ctx.lineTo(cx - 18, cy); ctx.lineTo(cx - 8, cy + 10); ctx.moveTo(cx + 60, cy); ctx.lineTo(cx + 18, cy); ctx.lineTo(cx + 8, cy + 10); ctx.stroke();
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill();
      // rudder line and marker
      const ry = H - 14;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(cx - 70, ry); ctx.lineTo(cx + 70, ry); ctx.stroke();
      ctx.strokeStyle = '#e6edf3'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 70, ry); ctx.lineTo(cx + 70, ry); ctx.moveTo(cx, ry - 6); ctx.lineTo(cx, ry + 6); ctx.stroke();
      const rx = cx + (o.rudder || 0) * 70;
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.moveTo(rx, ry - 7); ctx.lineTo(rx - 7, ry + 6); ctx.lineTo(rx + 7, ry + 6); ctx.closePath(); ctx.fill();
      // brakes
      for (const [x, v] of [[8, o.brakeLeft || 0], [W - 20, o.brakeRight || 0]]) {
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x, 12, 12, H - 40);
        ctx.fillStyle = '#ff6b6b'; const h = (H - 44) * Math.max(0, Math.min(1, v)); ctx.fillRect(x + 2, 14 + (H - 44) - h, 8, h);
      }
      // where the pilot looks
      const lx = W - 46, ly = 30;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(lx, ly, 16, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(lx + (o.lookX || 0) * 13, ly + (o.lookY || 0) * 13, 4, 0, Math.PI * 2); ctx.fill();
    },
  };
}
