import * as THREE from 'three';

export interface PrincipitoCutoutTextures {
  princeTexture: THREE.CanvasTexture;
  foxTexture: THREE.CanvasTexture;
  princeAspect: number;
  foxAspect: number;
  dispose: () => void;
}

export interface RoseCutoutTexture {
  texture: THREE.CanvasTexture;
  aspect: number;
  dispose: () => void;
}

type GradientStop = [number, string];

function linGrad(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: GradientStop[]
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  return g;
}

function radGrad(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  r0: number,
  x1: number,
  y1: number,
  r1: number,
  stops: GradientStop[]
): CanvasGradient {
  const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  return g;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const rad = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function dibujaEspada(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(212, 360);
  ctx.rotate(0.41);

  // Hoja de la espada
  ctx.fillStyle = linGrad(ctx, -5, 0, 5, 0, [
    [0, '#f3cf7a'],
    [0.45, '#c5892d'],
    [1, '#6b420f'],
  ]);
  ctx.beginPath();
  drawRoundedRectPath(ctx, -4.2, -12, 8.4, 122, 4);
  ctx.fill();

  // Brillo central de la hoja
  ctx.fillStyle = 'rgba(255, 242, 195, 0.65)';
  ctx.fillRect(-1.5, -6, 2.2, 112);

  // Guarda (cruz)
  ctx.fillStyle = linGrad(ctx, -18, -14, 18, -4, [
    [0, '#f4ca69'],
    [0.5, '#c78624'],
    [1, '#72440c'],
  ]);
  ctx.beginPath();
  ctx.ellipse(0, -10, 17, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Empuñadura
  ctx.fillStyle = linGrad(ctx, -4, -28, 5, -12, [
    [0, '#e8b44c'],
    [1, '#7d4b12'],
  ]);
  ctx.beginPath();
  drawRoundedRectPath(ctx, -3.8, -28, 7.6, 18, 3);
  ctx.fill();

  ctx.restore();
}

function dibujaBoton(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
) {
  ctx.fillStyle = 'rgba(40, 50, 10, 0.35)';
  ctx.beginPath();
  ctx.arc(x + 2, y + 2.5, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = radGrad(ctx, x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r, [
    [0, '#f7cf68'],
    [0.55, '#d48b24'],
    [1, '#784208'],
  ]);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function dibujaPrincipito(ctx: CanvasRenderingContext2D) {
  ctx.save();

  // Mano izquierda (derecha del Principito) sosteniendo la espada
  ctx.fillStyle = radGrad(ctx, 210, 348, 2, 214, 355, 16, [
    [0, '#f0cfb5'],
    [0.65, '#c49474'],
    [1, '#825a41'],
  ]);
  ctx.beginPath();
  ctx.ellipse(215, 355, 9, 15, 0.12, 0, Math.PI * 2);
  ctx.fill();

  // Espada sobre/junto a la mano
  dibujaEspada(ctx);

  // Mano derecha (izquierda del Principito)
  ctx.fillStyle = radGrad(ctx, 311, 348, 2, 315, 356, 16, [
    [0, '#e3bfa3'],
    [0.65, '#b38264'],
    [1, '#704a34'],
  ]);
  ctx.beginPath();
  ctx.ellipse(314, 356, 9.5, 15, -0.08, 0, Math.PI * 2);
  ctx.fill();

  // Faldón izquierdo del abrigo
  ctx.fillStyle = linGrad(ctx, 208, 345, 266, 445, [
    [0, '#8eb042'],
    [0.45, '#a6c456'],
    [0.82, '#73942c'],
    [1, '#3f5713'],
  ]);
  ctx.beginPath();
  ctx.moveTo(228, 336);
  ctx.lineTo(264, 336);
  ctx.lineTo(264, 446);
  ctx.quadraticCurveTo(234, 464, 210, 444);
  ctx.closePath();
  ctx.fill();

  // Faldón derecho del abrigo
  ctx.fillStyle = linGrad(ctx, 264, 345, 322, 445, [
    [0, '#4c6619'],
    [0.25, '#92b346'],
    [0.7, '#6c8c28'],
    [1, '#374b10'],
  ]);
  ctx.beginPath();
  ctx.moveTo(264, 336);
  ctx.lineTo(300, 336);
  ctx.lineTo(318, 444);
  ctx.quadraticCurveTo(294, 464, 264, 446);
  ctx.closePath();
  ctx.fill();

  // Pliegue oscuro central entre los dos faldones
  ctx.fillStyle = linGrad(ctx, 258, 365, 270, 450, [
    [0, 'rgba(35, 50, 10, 0)'],
    [0.5, 'rgba(25, 38, 6, 0.55)'],
    [1, 'rgba(20, 32, 4, 0.75)'],
  ]);
  ctx.beginPath();
  ctx.moveTo(264, 365);
  ctx.lineTo(271, 446);
  ctx.lineTo(257, 446);
  ctx.closePath();
  ctx.fill();

  // Torso superior del abrigo
  ctx.fillStyle = linGrad(ctx, 218, 260, 308, 335, [
    [0, '#9ec04e'],
    [0.35, '#83a637'],
    [0.75, '#5c7a20'],
    [1, '#364a0f'],
  ]);
  ctx.beginPath();
  ctx.moveTo(228, 264);
  ctx.quadraticCurveTo(264, 254, 300, 264);
  ctx.lineTo(302, 336);
  ctx.lineTo(226, 336);
  ctx.closePath();
  ctx.fill();

  // Brazo izquierdo
  ctx.fillStyle = linGrad(ctx, 204, 275, 236, 342, [
    [0, '#75962c'],
    [0.45, '#95b548'],
    [1, '#486117'],
  ]);
  ctx.beginPath();
  ctx.moveTo(232, 264);
  ctx.quadraticCurveTo(216, 274, 204, 338);
  ctx.quadraticCurveTo(216, 346, 229, 340);
  ctx.lineTo(238, 286);
  ctx.closePath();
  ctx.fill();

  // Brazo derecho
  ctx.fillStyle = linGrad(ctx, 290, 275, 326, 342, [
    [0, '#688725'],
    [0.5, '#4d6918'],
    [1, '#2b3d0b'],
  ]);
  ctx.beginPath();
  ctx.moveTo(296, 264);
  ctx.quadraticCurveTo(314, 274, 324, 338);
  ctx.quadraticCurveTo(312, 346, 299, 340);
  ctx.lineTo(290, 286);
  ctx.closePath();
  ctx.fill();

  // Cinturón rojo con curvatura 3D
  ctx.fillStyle = linGrad(ctx, 224, 332, 304, 344, [
    [0, '#bd4b32'],
    [0.45, '#a63822'],
    [0.82, '#782312'],
    [1, '#4d1409'],
  ]);
  ctx.beginPath();
  ctx.moveTo(226, 327);
  ctx.quadraticCurveTo(264, 335, 302, 327);
  ctx.lineTo(303, 341);
  ctx.quadraticCurveTo(264, 349, 225, 341);
  ctx.closePath();
  ctx.fill();

  // Cuello rojo en V
  ctx.fillStyle = linGrad(ctx, 238, 248, 290, 272, [
    [0, '#b8432b'],
    [0.5, '#8f2c1a'],
    [1, '#4d140a'],
  ]);
  ctx.beginPath();
  ctx.moveTo(240, 250);
  ctx.quadraticCurveTo(264, 258, 288, 250);
  ctx.lineTo(293, 262);
  ctx.quadraticCurveTo(278, 274, 264, 276);
  ctx.quadraticCurveTo(250, 274, 235, 262);
  ctx.closePath();
  ctx.fill();

  // Línea central del cuello
  ctx.strokeStyle = '#3d0f07';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(264, 256);
  ctx.lineTo(264, 276);
  ctx.stroke();

  // Botones dorados y hebilla
  dibujaBoton(ctx, 264, 294, 7.5);
  dibujaBoton(ctx, 264, 316, 7.5);
  dibujaBoton(ctx, 264, 338, 8.2);

  // Orejas
  ctx.fillStyle = radGrad(ctx, 205, 206, 2, 209, 212, 15, [
    [0, '#ebd0b9'],
    [0.7, '#c79e82'],
    [1, '#8f6950'],
  ]);
  ctx.beginPath();
  ctx.ellipse(209, 210, 11, 13, -0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = radGrad(ctx, 315, 206, 2, 319, 212, 15, [
    [0, '#c79a7c'],
    [0.7, '#9c6d52'],
    [1, '#66432e'],
  ]);
  ctx.beginPath();
  ctx.ellipse(319, 210, 11, 13, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Cabeza (esfera suave con sombreado 3D)
  ctx.fillStyle = radGrad(ctx, 242, 185, 10, 264, 202, 68, [
    [0, '#f5dfd0'],
    [0.45, '#e0bfa7'],
    [0.78, '#b58b70'],
    [1, '#7d5841'],
  ]);
  ctx.beginPath();
  ctx.ellipse(264, 202, 56, 56, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sombra proyectada del flequillo sobre la frente
  ctx.fillStyle = 'rgba(110, 68, 38, 0.22)';
  ctx.beginPath();
  ctx.moveTo(212, 186);
  ctx.quadraticCurveTo(256, 174, 315, 192);
  ctx.quadraticCurveTo(265, 188, 212, 194);
  ctx.closePath();
  ctx.fill();

  // Ojos ovalados oscuros
  ctx.fillStyle = '#362721';
  ctx.beginPath();
  ctx.ellipse(233, 201, 4.2, 6.2, 0.05, 0, Math.PI * 2);
  ctx.ellipse(287, 201, 4.4, 6.2, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Ceja izquierda sutil
  ctx.strokeStyle = 'rgba(130, 88, 58, 0.55)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(226, 183);
  ctx.quadraticCurveTo(232, 179, 239, 181);
  ctx.stroke();

  // Nariz 3D pequeña
  ctx.fillStyle = radGrad(ctx, 258, 211, 1, 260, 214, 7, [
    [0, '#f7e5d7'],
    [0.6, '#cca185'],
    [1, '#8f654b'],
  ]);
  ctx.beginPath();
  ctx.ellipse(260, 214, 5.5, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sonrisa delicada
  ctx.strokeStyle = '#6e4d3a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(261, 219, 11, 0.28 * Math.PI, 0.72 * Math.PI);
  ctx.stroke();

  // Cabello dorado esculpido — Capa trasera
  ctx.fillStyle = linGrad(ctx, 285, 125, 340, 210, [
    [0, '#cf7c22'],
    [0.6, '#9e510e'],
    [1, '#693105'],
  ]);
  ctx.beginPath();
  ctx.moveTo(295, 145);
  ctx.quadraticCurveTo(328, 152, 338, 166);
  ctx.quadraticCurveTo(324, 174, 342, 184);
  ctx.quadraticCurveTo(328, 198, 326, 210);
  ctx.lineTo(306, 204);
  ctx.closePath();
  ctx.fill();

  // Mechón lateral izquierdo
  ctx.fillStyle = linGrad(ctx, 194, 138, 232, 204, [
    [0, '#f0b44c'],
    [0.65, '#cf7d21'],
    [1, '#8f4b0c'],
  ]);
  ctx.beginPath();
  ctx.moveTo(214, 202);
  ctx.quadraticCurveTo(192, 174, 202, 148);
  ctx.quadraticCurveTo(214, 130, 236, 136);
  ctx.quadraticCurveTo(222, 168, 214, 202);
  ctx.closePath();
  ctx.fill();

  // Copete superior
  ctx.fillStyle = linGrad(ctx, 228, 90, 286, 145, [
    [0, '#f5c262'],
    [0.55, '#db8b2c'],
    [1, '#a65912'],
  ]);
  ctx.beginPath();
  ctx.moveTo(222, 132);
  ctx.quadraticCurveTo(234, 108, 253, 92);
  ctx.quadraticCurveTo(264, 96, 272, 114);
  ctx.quadraticCurveTo(306, 118, 332, 126);
  ctx.quadraticCurveTo(324, 148, 298, 156);
  ctx.quadraticCurveTo(256, 142, 222, 132);
  ctx.closePath();
  ctx.fill();

  // Flequillo principal barriendo hacia la derecha
  ctx.fillStyle = linGrad(ctx, 212, 122, 328, 182, [
    [0, '#f7ca72'],
    [0.42, '#e8a43e'],
    [0.78, '#c4711b'],
    [1, '#854109'],
  ]);
  ctx.beginPath();
  ctx.moveTo(212, 166);
  ctx.quadraticCurveTo(222, 116, 268, 120);
  ctx.quadraticCurveTo(302, 124, 334, 168);
  ctx.quadraticCurveTo(308, 186, 278, 182);
  ctx.quadraticCurveTo(246, 176, 224, 164);
  ctx.quadraticCurveTo(218, 180, 212, 194);
  ctx.closePath();
  ctx.fill();

  // Brillo superior en el flequillo
  ctx.fillStyle = 'rgba(255, 232, 168, 0.45)';
  ctx.beginPath();
  ctx.ellipse(258, 136, 26, 9, 0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function dibujaZorro(ctx: CanvasRenderingContext2D) {
  ctx.save();

  // Cola grande y esponjosa
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(392, 424);
  ctx.bezierCurveTo(436, 412, 450, 336, 442, 274);
  ctx.bezierCurveTo(434, 276, 404, 314, 396, 354);
  ctx.bezierCurveTo(388, 384, 384, 408, 392, 424);
  ctx.closePath();

  ctx.fillStyle = linGrad(ctx, 392, 340, 446, 415, [
    [0, '#c95a29'],
    [0.6, '#963612'],
    [1, '#5c1d07'],
  ]);
  ctx.fill();

  ctx.clip();
  ctx.fillStyle = linGrad(ctx, 406, 276, 444, 346, [
    [0, '#f7ece0'],
    [0.6, '#dbc7b4'],
    [1, '#a68d79'],
  ]);
  ctx.beginPath();
  ctx.moveTo(390, 265);
  ctx.lineTo(455, 265);
  ctx.lineTo(455, 342);
  ctx.quadraticCurveTo(436, 348, 426, 334);
  ctx.quadraticCurveTo(414, 346, 402, 334);
  ctx.lineTo(390, 342);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Anca / lomo derecho
  ctx.fillStyle = linGrad(ctx, 362, 365, 408, 438, [
    [0, '#d96b34'],
    [0.55, '#a64219'],
    [1, '#66220a'],
  ]);
  ctx.beginPath();
  ctx.ellipse(382, 406, 26, 38, 0.14, 0, Math.PI * 2);
  ctx.fill();

  // Pecho crema
  ctx.fillStyle = linGrad(ctx, 342, 368, 380, 430, [
    [0, '#f5eadc'],
    [0.6, '#d4c0ad'],
    [1, '#998270'],
  ]);
  ctx.beginPath();
  ctx.ellipse(362, 400, 18, 34, 0.06, 0, Math.PI * 2);
  ctx.fill();

  // Pata delantera izquierda
  ctx.fillStyle = linGrad(ctx, 338, 388, 358, 446, [
    [0, '#eb8244'],
    [0.6, '#c45724'],
    [1, '#7d2f0e'],
  ]);
  ctx.beginPath();
  ctx.moveTo(346, 384);
  ctx.quadraticCurveTo(337, 412, 341, 446);
  ctx.quadraticCurveTo(348, 452, 355, 444);
  ctx.quadraticCurveTo(358, 412, 355, 388);
  ctx.closePath();
  ctx.fill();

  // Pata delantera derecha
  ctx.fillStyle = linGrad(ctx, 366, 388, 388, 450, [
    [0, '#e67c3e'],
    [0.6, '#b84e1e'],
    [1, '#6e270a'],
  ]);
  ctx.beginPath();
  ctx.moveTo(378, 384);
  ctx.quadraticCurveTo(388, 414, 381, 452);
  ctx.quadraticCurveTo(373, 458, 367, 450);
  ctx.quadraticCurveTo(366, 416, 369, 388);
  ctx.closePath();
  ctx.fill();

  // Patitas oscuras
  ctx.fillStyle = '#4d2316';
  ctx.beginPath();
  ctx.ellipse(346, 447, 5, 3.2, 0, 0, Math.PI * 2);
  ctx.ellipse(373, 453, 5.5, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Oreja izquierda
  ctx.fillStyle = linGrad(ctx, 336, 286, 364, 336, [
    [0, '#b85c34'],
    [1, '#783114'],
  ]);
  ctx.beginPath();
  ctx.moveTo(338, 334);
  ctx.lineTo(341, 286);
  ctx.lineTo(366, 316);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = linGrad(ctx, 342, 294, 360, 326, [
    [0, '#f2e1d0'],
    [1, '#bda693'],
  ]);
  ctx.beginPath();
  ctx.moveTo(342, 328);
  ctx.lineTo(344, 294);
  ctx.lineTo(361, 316);
  ctx.closePath();
  ctx.fill();

  // Oreja derecha
  ctx.fillStyle = linGrad(ctx, 376, 300, 414, 340, [
    [0, '#c96636'],
    [1, '#7d3112'],
  ]);
  ctx.beginPath();
  ctx.moveTo(378, 316);
  ctx.lineTo(411, 298);
  ctx.lineTo(400, 342);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = linGrad(ctx, 384, 306, 404, 336, [
    [0, '#f5e8da'],
    [1, '#c4ae9b'],
  ]);
  ctx.beginPath();
  ctx.moveTo(382, 318);
  ctx.lineTo(406, 304);
  ctx.lineTo(396, 336);
  ctx.closePath();
  ctx.fill();

  // Cabeza del zorro
  ctx.fillStyle = radGrad(ctx, 362, 328, 6, 368, 344, 42, [
    [0, '#eb8b4f'],
    [0.6, '#cf632d'],
    [1, '#8a3614'],
  ]);
  ctx.beginPath();
  ctx.moveTo(332, 344);
  ctx.quadraticCurveTo(346, 314, 372, 314);
  ctx.quadraticCurveTo(398, 316, 405, 348);
  ctx.quadraticCurveTo(382, 368, 352, 368);
  ctx.quadraticCurveTo(334, 362, 332, 344);
  ctx.closePath();
  ctx.fill();

  // Mejillas y hocico crema
  ctx.fillStyle = linGrad(ctx, 334, 348, 396, 374, [
    [0, '#f5eadc'],
    [0.55, '#d6c3b2'],
    [1, '#9c8575'],
  ]);
  ctx.beginPath();
  ctx.moveTo(332, 345);
  ctx.quadraticCurveTo(348, 342, 362, 352);
  ctx.quadraticCurveTo(386, 356, 404, 351);
  ctx.quadraticCurveTo(392, 374, 362, 374);
  ctx.quadraticCurveTo(338, 372, 332, 345);
  ctx.closePath();
  ctx.fill();

  // Ojos oscuros
  ctx.fillStyle = '#2b1f1b';
  ctx.beginPath();
  ctx.arc(348, 338, 3.2, 0, Math.PI * 2);
  ctx.arc(378, 343, 3.6, 0, Math.PI * 2);
  ctx.fill();

  // Nariz oscura brillante
  ctx.fillStyle = radGrad(ctx, 352, 349, 1, 354, 352, 7, [
    [0, '#63554e'],
    [0.45, '#261c18'],
    [1, '#120c0a'],
  ]);
  ctx.beginPath();
  ctx.ellipse(354, 352, 6.5, 4.2, 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Generates high-DPI transparent CanvasTextures for both the Little Prince
 * and the Fox directly from the vector-like 2D canvas drawing in principito.html.
 */
export function createPrincipitoCutoutTextures(): PrincipitoCutoutTextures {
  const scale = 2;

  const princeW = 205;
  const princeH = 382;
  const princeCanvas = document.createElement('canvas');
  princeCanvas.width = princeW * scale;
  princeCanvas.height = princeH * scale;
  const pCtx = princeCanvas.getContext('2d');
  if (pCtx) {
    pCtx.scale(scale, scale);
    pCtx.translate(-150, -86);
    dibujaPrincipito(pCtx);
  }

  const foxW = 133;
  const foxH = 196;
  const foxCanvas = document.createElement('canvas');
  foxCanvas.width = foxW * scale;
  foxCanvas.height = foxH * scale;
  const fCtx = foxCanvas.getContext('2d');
  if (fCtx) {
    fCtx.scale(scale, scale);
    fCtx.translate(-325, -266);
    dibujaZorro(fCtx);
  }

  const princeTexture = new THREE.CanvasTexture(princeCanvas);
  princeTexture.colorSpace = THREE.SRGBColorSpace;
  princeTexture.anisotropy = 4;
  princeTexture.needsUpdate = true;

  const foxTexture = new THREE.CanvasTexture(foxCanvas);
  foxTexture.colorSpace = THREE.SRGBColorSpace;
  foxTexture.anisotropy = 4;
  foxTexture.needsUpdate = true;

  return {
    princeTexture,
    foxTexture,
    princeAspect: princeW / princeH,
    foxAspect: foxW / foxH,
    dispose: () => {
      princeTexture.dispose();
      foxTexture.dispose();
    },
  };
}

function dibujaRosaEnCupula(ctx: CanvasRenderingContext2D) {
  ctx.save();

  // 1. Peana redonda cálida en perspectiva (a juego con la base de principito.html)
  ctx.fillStyle = linGrad(ctx, 34, 286, 206, 326, [
    [0, '#c8956e'],
    [0.5, '#a36c46'],
    [1, '#784626'],
  ]);
  ctx.beginPath();
  ctx.ellipse(120, 305, 84, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = linGrad(ctx, 42, 276, 198, 314, [
    [0, '#f5dcc2'],
    [0.45, '#e8c7a8'],
    [0.82, '#cfa07b'],
    [1, '#a66e48'],
  ]);
  ctx.beginPath();
  ctx.ellipse(120, 294, 84, 21, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 246, 232, 0.6)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(120, 294, 83, 20, 0, Math.PI, Math.PI * 2);
  ctx.stroke();

  // Sombra interior bajo la campana y tallo
  ctx.fillStyle = 'rgba(92, 52, 25, 0.28)';
  ctx.beginPath();
  ctx.ellipse(122, 294, 62, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Halo cálido detrás del capullo de la rosa
  ctx.fillStyle = radGrad(ctx, 120, 126, 6, 120, 126, 66, [
    [0, 'rgba(255, 232, 186, 0.52)'],
    [0.55, 'rgba(255, 198, 178, 0.22)'],
    [1, 'rgba(255, 198, 178, 0)'],
  ]);
  ctx.beginPath();
  ctx.arc(120, 126, 66, 0, Math.PI * 2);
  ctx.fill();

  // 3. Tallo verde oliva curvo (paleta coordinada con el abrigo del Principito)
  ctx.lineCap = 'round';
  ctx.strokeStyle = linGrad(ctx, 112, 155, 130, 290, [
    [0, '#9ec04e'],
    [0.55, '#688a26'],
    [1, '#364a0f'],
  ]);
  ctx.lineWidth = 8.5;
  ctx.beginPath();
  ctx.moveTo(120, 154);
  ctx.bezierCurveTo(114, 198, 127, 246, 120, 290);
  ctx.stroke();

  // Luz sutil izquierda en el tallo
  ctx.strokeStyle = 'rgba(205, 230, 135, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(117.5, 160);
  ctx.bezierCurveTo(112.5, 198, 124, 244, 118, 286);
  ctx.stroke();

  // Espinitas del tallo
  ctx.fillStyle = '#55731a';
  ctx.beginPath();
  ctx.moveTo(117, 194);
  ctx.lineTo(106, 189);
  ctx.lineTo(116, 201);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(124, 242);
  ctx.lineTo(135, 238);
  ctx.lineTo(124, 249);
  ctx.closePath();
  ctx.fill();

  // Hoja izquierda esculpida con nervadura
  ctx.save();
  ctx.translate(115, 224);
  ctx.rotate(-0.48);
  ctx.fillStyle = linGrad(ctx, -44, -14, 0, 14, [
    [0, '#a6c456'],
    [0.55, '#6c8c28'],
    [1, '#374b10'],
  ]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-24, -22, -48, -6);
  ctx.quadraticCurveTo(-24, 16, 0, 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 238, 165, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.quadraticCurveTo(-22, -4, -42, -5);
  ctx.stroke();
  ctx.restore();

  // Hoja derecha esculpida con nervadura
  ctx.save();
  ctx.translate(123, 206);
  ctx.rotate(0.42);
  ctx.fillStyle = linGrad(ctx, 0, -14, 46, 14, [
    [0, '#95b548'],
    [0.6, '#5c7a20'],
    [1, '#2b3d0b'],
  ]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(24, -20, 48, -4);
  ctx.quadraticCurveTo(22, 16, 0, 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(205, 230, 145, 0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.quadraticCurveTo(22, -3, 42, -3);
  ctx.stroke();
  ctx.restore();

  // 4. Pétalo caído sobre la peana
  ctx.save();
  ctx.translate(148, 290);
  ctx.rotate(0.18);
  ctx.fillStyle = linGrad(ctx, -12, -5, 14, 6, [
    [0, '#f26a7e'],
    [0.6, '#b8253a'],
    [1, '#6e0d1d'],
  ]);
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 5. Cáliz verde en la base del capullo
  ctx.fillStyle = linGrad(ctx, 102, 142, 138, 166, [
    [0, '#8eb042'],
    [0.5, '#5c7a20'],
    [1, '#2b3d0b'],
  ]);
  ctx.beginPath();
  ctx.moveTo(106, 152);
  ctx.quadraticCurveTo(94, 158, 92, 166);
  ctx.quadraticCurveTo(108, 162, 120, 166);
  ctx.quadraticCurveTo(134, 162, 148, 166);
  ctx.quadraticCurveTo(146, 158, 134, 152);
  ctx.closePath();
  ctx.fill();

  // 6. Capullo de la rosa aterciopelada en capas
  // Pétalo trasero superior
  ctx.fillStyle = linGrad(ctx, 94, 82, 146, 138, [
    [0, '#ff9aa8'],
    [0.42, '#e03a52'],
    [1, '#851024'],
  ]);
  ctx.beginPath();
  ctx.moveTo(92, 122);
  ctx.bezierCurveTo(86, 84, 154, 84, 148, 122);
  ctx.quadraticCurveTo(120, 140, 92, 122);
  ctx.closePath();
  ctx.fill();

  // Pétalo envolvente izquierdo
  ctx.fillStyle = radGrad(ctx, 96, 114, 4, 110, 130, 38, [
    [0, '#ffa3b0'],
    [0.48, '#e63e57'],
    [1, '#8f1327'],
  ]);
  ctx.beginPath();
  ctx.moveTo(120, 156);
  ctx.bezierCurveTo(82, 150, 78, 102, 108, 98);
  ctx.bezierCurveTo(126, 102, 132, 132, 120, 156);
  ctx.closePath();
  ctx.fill();

  // Pétalo envolvente derecho
  ctx.fillStyle = radGrad(ctx, 138, 116, 4, 130, 132, 38, [
    [0, '#f26b7f'],
    [0.5, '#c42139'],
    [1, '#630918'],
  ]);
  ctx.beginPath();
  ctx.moveTo(118, 156);
  ctx.bezierCurveTo(156, 152, 162, 104, 132, 100);
  ctx.bezierCurveTo(114, 104, 108, 134, 118, 156);
  ctx.closePath();
  ctx.fill();

  // Pétalo frontal central
  ctx.fillStyle = radGrad(ctx, 114, 118, 3, 120, 132, 28, [
    [0, '#ffb3be'],
    [0.45, '#e84860'],
    [0.85, '#a6172d'],
    [1, '#5e0816'],
  ]);
  ctx.beginPath();
  ctx.moveTo(120, 155);
  ctx.bezierCurveTo(96, 148, 96, 110, 120, 108);
  ctx.bezierCurveTo(144, 110, 144, 148, 120, 155);
  ctx.closePath();
  ctx.fill();

  // Espiral interior oscura del corazón de la rosa
  ctx.strokeStyle = '#5c0816';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(120, 116, 10, 0.15 * Math.PI, 1.35 * Math.PI);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 205, 214, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(118, 114, 14, 1.1 * Math.PI, 1.82 * Math.PI);
  ctx.stroke();

  // 7. Cúpula de cristal protectora (con perilla y reflejos curvos)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(54, 290);
  ctx.lineTo(54, 128);
  ctx.bezierCurveTo(54, 64, 186, 64, 186, 128);
  ctx.lineTo(186, 290);
  ctx.quadraticCurveTo(120, 304, 54, 290);
  ctx.closePath();

  // Relleno cristalino muy sutil para conservar el brillo de la rosa
  ctx.fillStyle = linGrad(ctx, 54, 80, 186, 280, [
    [0, 'rgba(255, 252, 242, 0.24)'],
    [0.3, 'rgba(210, 234, 255, 0.08)'],
    [0.75, 'rgba(210, 234, 255, 0.12)'],
    [1, 'rgba(255, 246, 224, 0.22)'],
  ]);
  ctx.fill();

  // Contorno del vidrio
  ctx.strokeStyle = 'rgba(255, 249, 235, 0.78)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Borde inferior elíptico donde apoya el cristal
  ctx.strokeStyle = 'rgba(255, 245, 222, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(120, 290, 66, 12, 0, 0, Math.PI);
  ctx.stroke();

  // Reflejo luminoso curvo izquierdo
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(67, 272);
  ctx.lineTo(67, 134);
  ctx.quadraticCurveTo(68, 94, 98, 82);
  ctx.stroke();

  // Reflejo secundario derecho
  ctx.strokeStyle = 'rgba(255, 248, 230, 0.32)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(175, 266);
  ctx.lineTo(175, 146);
  ctx.stroke();
  ctx.restore();

  // Perilla superior de la cúpula de cristal
  ctx.fillStyle = radGrad(ctx, 117, 63, 1.5, 120, 66, 10, [
    [0, '#ffffff'],
    [0.5, '#f6dfb8'],
    [1, '#b88c52'],
  ]);
  ctx.beginPath();
  ctx.arc(120, 66, 8.5, 0, Math.PI * 2);
  ctx.fill();

  // 8. Destellitos dorados mágicos dentro/junto a la cúpula
  const drawSparkle = (sx: number, sy: number, r: number) => {
    ctx.fillStyle = 'rgba(255, 234, 158, 0.92)';
    ctx.beginPath();
    ctx.moveTo(sx, sy - r);
    ctx.quadraticCurveTo(sx, sy, sx + r, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy + r);
    ctx.quadraticCurveTo(sx, sy, sx - r, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy - r);
    ctx.closePath();
    ctx.fill();
  };
  drawSparkle(84, 122, 6);
  drawSparkle(158, 108, 4.5);
  drawSparkle(152, 168, 4);

  ctx.restore();
}

/**
 * Generates a high-DPI transparent CanvasTexture for the Little Prince's Rose
 * under its glass dome, matching the 2D shaded illustration style of principito.html.
 */
export function createRoseDomeCutoutTexture(): RoseCutoutTexture {
  const scale = 2;
  const width = 240;
  const height = 340;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(scale, scale);
    dibujaRosaEnCupula(ctx);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  return {
    texture,
    aspect: width / height,
    dispose: () => {
      texture.dispose();
    },
  };
}
