// ============================================================================
// ElectroLab Multi-Page Submission-Ready A4 PDF Lab Report Generator
// Uses dynamic `import('jspdf')` so initial bundle stays lean on budget Android
// ============================================================================

import { Capacitor, registerPlugin } from '@capacitor/core';
import { CircuitComponent, CircuitWire, SimulationResult } from '../types/circuit';
import {
  LabReportData,
  LabReportOptions,
  SafetyStatus,
  analyzeCircuitForReport,
} from './pdfReportData';
import { renderSchematicPng, renderWorkbenchSnapshotPng } from './pdfSchematicRenderer';

interface PdfSharePlugin {
  sharePdf(options: { base64: string; fileName: string; title: string }): Promise<{
    success: boolean;
    message?: string;
  }>;
}

const NativePdfShare = registerPlugin<PdfSharePlugin>('PdfShare');

// A4 geometry in mm
const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_L = 14;
const MARGIN_R = 14;
const CONTENT_W = PAGE_W - MARGIN_L - MARGIN_R; // 182 mm
const HEADER_BOTTOM = 19;
const FOOTER_TOP = PAGE_H - 14;

// Palette (print-friendly engineering navy + cyan + slate)
const COL_NAVY: [number, number, number] = [12, 34, 64];
const COL_SKY: [number, number, number] = [2, 132, 199];
const COL_SKY_DARK: [number, number, number] = [3, 105, 161];
const COL_SKY_LIGHT: [number, number, number] = [240, 249, 255];
const COL_SLATE_900: [number, number, number] = [15, 23, 42];
const COL_SLATE_700: [number, number, number] = [51, 65, 85];
const COL_SLATE_500: [number, number, number] = [100, 116, 139];
const COL_SLATE_200: [number, number, number] = [226, 232, 240];
const COL_SLATE_100: [number, number, number] = [241, 245, 249];
const COL_SLATE_50: [number, number, number] = [248, 250, 252];
const COL_GREEN: [number, number, number] = [5, 150, 105];
const COL_GREEN_BG: [number, number, number] = [236, 253, 245];
const COL_AMBER: [number, number, number] = [217, 119, 6];
const COL_AMBER_BG: [number, number, number] = [254, 243, 199];
const COL_RED: [number, number, number] = [220, 38, 38];
const COL_RED_BG: [number, number, number] = [254, 242, 242];

/**
 * Ensures every string uses WinAnsi-safe characters so jsPDF built-in Helvetica
 * never renders garbled/missing glyphs in any PDF viewer.
 */
export function sanitizePdfText(input: string): string {
  if (!input) return '';
  return String(input)
    .replace(/Ω/g, ' ohm')
    .replace(/₹/g, 'Rs.')
    .replace(/µ/g, 'u')
    .replace(/μ/g, 'u')
    .replace(/⊕/g, ' XOR ')
    .replace(/·/g, ' * ')
    .replace(/•/g, '|')
    .replace(/×/g, 'x')
    .replace(/±/g, '+/-')
    .replace(/√/g, 'sqrt')
    .replace(/π/g, 'pi')
    .replace(/τ/g, 'tau')
    .replace(/β/g, 'beta')
    .replace(/Σ/g, 'Sum')
    .replace(/≈/g, '~')
    .replace(/–/g, '-')
    .replace(/—/g, '-')
    .replace(/−/g, '-')
    .replace(/₀/g, '0')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/A\u0305/g, "A'")
    .replace(/B\u0305/g, "B'")
    .replace(/\u0305/g, "'")
    .replace(/“|”/g, '"')
    .replace(/‘|’/g, "'")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#64748b').replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 100,
      parseInt(clean[1] + clean[1], 16) || 116,
      parseInt(clean[2] + clean[2], 16) || 139,
    ];
  }
  const n = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(n)) return [100, 116, 139];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function statusColors(status: SafetyStatus): {
  bg: [number, number, number];
  fg: [number, number, number];
} {
  if (status === 'Blown' || status === 'Overloaded') return { bg: COL_RED_BG, fg: COL_RED };
  if (status === 'Warning') return { bg: COL_AMBER_BG, fg: COL_AMBER };
  return { bg: COL_GREEN_BG, fg: COL_GREEN };
}

function sanitizeFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `electrolab-${slug || 'circuit'}-lab-report.pdf`;
}

export interface GeneratedPdfResult {
  fileName: string;
  pageCount: number;
  sizeBytes: number;
  sharedVia: 'capacitor_fileprovider' | 'web_download';
}

/**
 * Generates the multi-page A4 jsPDF document instance (useful for both export and verification tests)
 */
export async function buildLabReportPdfDocument(
  components: CircuitComponent[],
  wires: CircuitWire[],
  simulation: SimulationResult,
  options: LabReportOptions,
  live3dSnapshotDataUrl?: string | null
) {
  const { jsPDF } = await import('jspdf');
  const data = analyzeCircuitForReport(components, wires, simulation, options);

  // Render high-res diagrams offscreen when running in browser context
  const hasDom = typeof document !== 'undefined';
  const schematicPng =
    hasDom && options.includeSchematic
      ? renderSchematicPng(components, wires, simulation, options.experimentTitle)
      : null;
  const workbenchPng =
    hasDom && options.include3DSnapshot
      ? await renderWorkbenchSnapshotPng(components, wires, simulation, live3dSnapshotDataUrl)
      : null;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  doc.setProperties({
    title: sanitizePdfText(options.experimentTitle),
    subject: sanitizePdfText(options.subjectName || 'Electronics Engineering Lab Report'),
    author: sanitizePdfText(options.studentName || 'ElectroLab Student'),
    creator: 'ElectroLab Virtual Electronics Lab',
  });

  const drawSectionHeading = (num: string, title: string, y: number): number => {
    doc.setFillColor(...COL_SKY_LIGHT);
    doc.setDrawColor(...COL_SKY);
    doc.setLineWidth(0.4);
    doc.roundedRect(MARGIN_L, y, CONTENT_W, 8, 1.5, 1.5, 'F');
    doc.setFillColor(...COL_SKY);
    doc.rect(MARGIN_L, y, 2.2, 8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...COL_NAVY);
    doc.text(sanitizePdfText(`${num}. ${title.toUpperCase()}`), MARGIN_L + 5.2, y + 5.4);
    return y + 11.5;
  };

  const drawWrappedText = (
    text: string,
    x: number,
    y: number,
    maxW: number,
    fontSize: number,
    lineH: number,
    color: [number, number, number] = COL_SLATE_700,
    style: 'normal' | 'bold' | 'italic' = 'normal'
  ): number => {
    doc.setFont('helvetica', style);
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(sanitizePdfText(text), maxW) as string[];
    for (const line of lines) {
      if (y > FOOTER_TOP - 4) {
        doc.addPage();
        y = HEADER_BOTTOM + 4;
        doc.setFont('helvetica', style);
        doc.setFontSize(fontSize);
        doc.setTextColor(...color);
      }
      doc.text(line, x, y);
      y += lineH;
    }
    return y;
  };

  const ensureSpace = (currentY: number, needed: number): number => {
    if (currentY + needed > FOOTER_TOP - 3) {
      doc.addPage();
      return HEADER_BOTTOM + 4;
    }
    return currentY;
  };

  // ==========================================================================
  // PAGE 1 — COVER & CIRCUIT OVERVIEW
  // ==========================================================================
  // Top hero engineering banner
  doc.setFillColor(...COL_NAVY);
  doc.rect(0, 0, PAGE_W, 56, 'F');
  doc.setFillColor(...COL_SKY);
  doc.rect(0, 56, PAGE_W, 2.2, 'F');

  // Subtle decorative circuit traces in banner corner
  doc.setDrawColor(24, 72, 118);
  doc.setLineWidth(0.5);
  doc.line(156, 12, 198, 12);
  doc.line(164, 22, 198, 22);
  doc.line(174, 34, 198, 34);
  doc.circle(156, 12, 1.4, 'S');
  doc.circle(164, 22, 1.4, 'S');
  doc.circle(174, 34, 1.4, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(125, 211, 252);
  doc.text('ELECTROLAB  |  VIRTUAL ELECTRONICS & SPICE LABORATORY', MARGIN_L, 15);

  doc.setFontSize(22);
  doc.setTextColor(255, 255, 255);
  doc.text('ELECTROLAB - CIRCUIT LAB REPORT', MARGIN_L, 27);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(226, 232, 240);
  const titleLines = doc.splitTextToSize(sanitizePdfText(options.experimentTitle), CONTENT_W - 10) as string[];
  doc.text(titleLines.slice(0, 2), MARGIN_L, 37);

  // Badge pill on banner
  doc.setFillColor(...COL_SKY);
  doc.roundedRect(MARGIN_L, 45.5, 58, 6.2, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(255, 255, 255);
  doc.text(
    options.isProVerified ? 'SUBMISSION READY  |  VERIFIED' : 'ACADEMIC PRACTICAL SUBMISSION',
    MARGIN_L + 3.5,
    49.6
  );

  // Tags right of badge
  let tagX = MARGIN_L + 62;
  doc.setFontSize(6.8);
  for (const tag of data.circuitSummaryTags.slice(0, 3)) {
    const cleanTag = sanitizePdfText(tag.toUpperCase());
    const tw = doc.getTextWidth(cleanTag) + 6;
    if (tagX + tw > PAGE_W - MARGIN_R) break;
    doc.setFillColor(30, 58, 95);
    doc.roundedRect(tagX, 45.5, tw, 6.2, 2, 2, 'F');
    doc.setTextColor(186, 230, 253);
    doc.text(cleanTag, tagX + 3, 49.6);
    tagX += tw + 2.5;
  }

  let y = 65;

  // Student / College Metadata Card
  doc.setFillColor(...COL_SLATE_50);
  doc.setDrawColor(...COL_SLATE_200);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN_L, y, CONTENT_W, 42, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...COL_SKY_DARK);
  doc.text('STUDENT & EXPERIMENT DETAILS', MARGIN_L + 4, y + 6);
  doc.setDrawColor(...COL_SLATE_200);
  doc.line(MARGIN_L + 4, y + 8.5, MARGIN_L + CONTENT_W - 4, y + 8.5);

  const metaFields: [string, string, string, string][] = [
    [
      'Student Name:',
      options.studentName || '____________________________',
      'Roll No. / ID:',
      options.rollNumber || '______________________',
    ],
    [
      'College / School:',
      options.collegeName || '____________________________',
      'Date:',
      options.date || new Date().toLocaleDateString(),
    ],
    [
      'Instructor / Guide:',
      options.instructorName || '____________________________',
      'Subject:',
      options.subjectName || 'Electronics Lab',
    ],
    [
      'Simulation Engine:',
      'ElectroLab MNA / SPICE Solver v1.0',
      'Circuit Status:',
      data.hasShortCircuit ? 'SHORT CIRCUIT FAULT' : 'VERIFIED / ACTIVE',
    ],
  ];

  let my = y + 14.5;
  for (const [l1, v1, l2, v2] of metaFields) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...COL_SLATE_500);
    doc.text(l1, MARGIN_L + 4, my);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...COL_SLATE_900);
    doc.text(sanitizePdfText(v1).slice(0, 38), MARGIN_L + 33, my);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...COL_SLATE_500);
    doc.text(l2, MARGIN_L + 106, my);
    doc.setFont('helvetica', l2 === 'Circuit Status:' ? 'bold' : 'normal');
    doc.setTextColor(
      ...(l2 === 'Circuit Status:'
        ? data.hasShortCircuit
          ? COL_RED
          : COL_GREEN
        : COL_SLATE_900)
    );
    doc.text(sanitizePdfText(v2).slice(0, 28), MARGIN_L + 128, my);
    my += 7.8;
  }

  y += 48;

  // 4 KPI Metric Cards
  const kpis = [
    { label: 'TOTAL COMPONENTS', value: `${data.totalComponents}`, sub: `${data.activeNodes} active nodes`, color: COL_SKY },
    { label: 'TOTAL WIRES / NETS', value: `${data.totalWires}`, sub: 'Pin-to-pin mapped', color: COL_NAVY },
    {
      label: 'TOTAL CURRENT (SIM)',
      value: `${data.totalCurrentMa.toFixed(2)} mA`,
      sub: `Source: ${data.supplyVoltageV.toFixed(1)} V`,
      color: COL_GREEN,
    },
    {
      label: 'POWER DISSIPATION',
      value: `${data.totalPowerMw.toFixed(2)} mW`,
      sub: data.hasShortCircuit ? 'Fault detected' : 'Safe envelope',
      color: data.hasShortCircuit ? COL_RED : COL_AMBER,
    },
  ];
  const cardGap = 3.5;
  const cardW = (CONTENT_W - cardGap * 3) / 4;
  kpis.forEach((k, idx) => {
    const cx = MARGIN_L + idx * (cardW + cardGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...COL_SLATE_200);
    doc.roundedRect(cx, y, cardW, 20, 2, 2, 'FD');
    doc.setFillColor(...k.color);
    doc.rect(cx, y, cardW, 2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...COL_SLATE_500);
    doc.text(k.label, cx + cardW / 2, y + 6.8, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...k.color);
    doc.text(k.value, cx + cardW / 2, y + 13.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.7);
    doc.setTextColor(...COL_SLATE_500);
    doc.text(k.sub, cx + cardW / 2, y + 17.8, { align: 'center' });
  });

  y += 27;

  // Section 1: Aim / Objective
  y = drawSectionHeading('1', 'Aim / Objective', y);
  doc.setFillColor(...COL_SLATE_50);
  doc.setDrawColor(...COL_SKY);
  doc.setLineWidth(0.35);
  const objLines = doc.splitTextToSize(sanitizePdfText(options.objective), CONTENT_W - 10) as string[];
  const objBoxH = Math.max(14, objLines.length * 4.8 + 7);
  doc.roundedRect(MARGIN_L, y, CONTENT_W, objBoxH, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...COL_SLATE_900);
  doc.text(objLines, MARGIN_L + 5, y + 6);
  y += objBoxH + 7;

  // Section 2: Theory & Working Principle
  y = drawSectionHeading('2', 'Theory & Working Principle', y);
  for (const para of data.theoryParagraphs) {
    const colonIdx = para.indexOf(':');
    if (colonIdx > 0 && colonIdx < 42) {
      const lead = sanitizePdfText(para.slice(0, colonIdx + 1));
      const body = sanitizePdfText(para.slice(colonIdx + 1).trim());
      y = ensureSpace(y, 12);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(...COL_SKY_DARK);
      doc.text(`- ${lead}`, MARGIN_L + 1.5, y);
      y += 4.3;
      y = drawWrappedText(body, MARGIN_L + 4.5, y, CONTENT_W - 6, 8.6, 4.3, COL_SLATE_700);
      y += 2.2;
    } else {
      y = drawWrappedText(para, MARGIN_L + 1.5, y, CONTENT_W - 3, 8.7, 4.3, COL_SLATE_700);
      y += 2.5;
    }
  }

  // Mini TOC box at bottom of Page 1 if room allows
  if (y < FOOTER_TOP - 28) {
    const tocY = FOOTER_TOP - 24;
    doc.setFillColor(...COL_SLATE_100);
    doc.setDrawColor(...COL_SLATE_200);
    doc.roundedRect(MARGIN_L, tocY, CONTENT_W, 18, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...COL_NAVY);
    doc.text('REPORT CONTENTS OVERVIEW', MARGIN_L + 4, tocY + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(...COL_SLATE_700);
    doc.text('Page 1: Cover, Objective & Theory', MARGIN_L + 4, tocY + 10);
    doc.text('Page 2: Schematic, 3D Snapshot & Wiring Table', MARGIN_L + 66, tocY + 10);
    doc.text('Page 3: BOM (Color Bands), Measurements & Formulas', MARGIN_L + 4, tocY + 14.5);
    doc.text(
      `Page 4: Observations${data.hasLogicGates && options.includeTruthTable ? ', Truth Table' : ''} & Safety   |   Page 5: Result & Viva`,
      MARGIN_L + 66,
      tocY + 14.5
    );
  }

  // ==========================================================================
  // PAGE 2 — VISUAL CIRCUIT DIAGRAMS & PIN-TO-PIN WIRING TABLE
  // ==========================================================================
  doc.addPage();
  y = HEADER_BOTTOM + 3;
  y = drawSectionHeading('3', 'Visual Circuit Diagrams', y);

  if (options.includeSchematic && schematicPng) {
    const imgW = CONTENT_W;
    const imgH = Math.min(88, (imgW * 760) / 1400);
    doc.setDrawColor(...COL_SLATE_200);
    doc.setLineWidth(0.35);
    doc.roundedRect(MARGIN_L, y, imgW, imgH, 1.5, 1.5, 'S');
    doc.addImage(schematicPng, 'PNG', MARGIN_L + 0.5, y + 0.5, imgW - 1, imgH - 1, undefined, 'FAST');
    y += imgH + 3;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.6);
    doc.setTextColor(...COL_SLATE_500);
    doc.text(
      'Figure 1.0: Print-friendly IEEE schematic diagram rendered from the active ElectroLab circuit with component values.',
      PAGE_W / 2,
      y,
      { align: 'center' }
    );
    y += 6;
  } else {
    y = drawWrappedText(
      'Schematic diagram was omitted by report export settings.',
      MARGIN_L + 2,
      y,
      CONTENT_W - 4,
      8.5,
      4.5,
      COL_SLATE_500,
      'italic'
    );
    y += 3;
  }

  if (options.include3DSnapshot && workbenchPng) {
    const imgW = CONTENT_W;
    const imgH = Math.min(82, (imgW * 720) / 1400);
    y = ensureSpace(y, imgH + 10);
    doc.addImage(workbenchPng, 'PNG', MARGIN_L, y, imgW, imgH, undefined, 'FAST');
    y += imgH + 3;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.6);
    doc.setTextColor(...COL_SLATE_500);
    doc.text(
      'Figure 2.0: Workbench / 3D PBR circuit layout snapshot captured from ElectroLab live simulation canvas.',
      PAGE_W / 2,
      y,
      { align: 'center' }
    );
    y += 6;
  }

  // Pin-to-Pin Wiring Table
  y = ensureSpace(y, 26);
  y = drawSectionHeading('4', 'Pin-to-Pin Wiring & Netlist Table', y);

  const wireCols = [
    { label: 'Wire #', w: 18, align: 'center' as const },
    { label: 'From Component:Pin', w: 46, align: 'left' as const },
    { label: 'To Component:Pin', w: 46, align: 'left' as const },
    { label: 'Wire Color', w: 38, align: 'left' as const },
    { label: 'Live Current', w: 34, align: 'right' as const },
  ];

  const drawWireHeader = (hy: number): number => {
    doc.setFillColor(...COL_NAVY);
    doc.rect(MARGIN_L, hy, CONTENT_W, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(255, 255, 255);
    let cx = MARGIN_L;
    for (const c of wireCols) {
      const tx = c.align === 'center' ? cx + c.w / 2 : c.align === 'right' ? cx + c.w - 2.5 : cx + 2.5;
      doc.text(c.label, tx, hy + 4.8, { align: c.align });
      cx += c.w;
    }
    return hy + 7;
  };

  y = drawWireHeader(y);
  if (data.wiringRows.length === 0) {
    doc.setDrawColor(...COL_SLATE_200);
    doc.rect(MARGIN_L, y, CONTENT_W, 8, 'S');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...COL_SLATE_500);
    doc.text('No wire connections placed yet.', PAGE_W / 2, y + 5.2, { align: 'center' });
    y += 8;
  } else {
    data.wiringRows.forEach((wr, idx) => {
      if (y + 6.4 > FOOTER_TOP - 2) {
        doc.addPage();
        y = HEADER_BOTTOM + 4;
        y = drawWireHeader(y);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(...COL_SLATE_50);
        doc.rect(MARGIN_L, y, CONTENT_W, 6.2, 'F');
      }
      doc.setDrawColor(...COL_SLATE_200);
      doc.setLineWidth(0.2);
      doc.rect(MARGIN_L, y, CONTENT_W, 6.2, 'S');

      let cx = MARGIN_L;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(...COL_SKY_DARK);
      doc.text(wr.wireNum, cx + wireCols[0].w / 2, y + 4.2, { align: 'center' });
      cx += wireCols[0].w;

      doc.setFont('courier', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(...COL_SLATE_900);
      doc.text(sanitizePdfText(wr.from), cx + 2.5, y + 4.2);
      cx += wireCols[1].w;

      doc.text(sanitizePdfText(wr.to), cx + 2.5, y + 4.2);
      cx += wireCols[2].w;

      // Color swatch pill
      const rgb = hexToRgb(wr.colorHex);
      doc.setFillColor(...rgb);
      doc.setDrawColor(100, 116, 139);
      doc.roundedRect(cx + 2.5, y + 1.6, 5.5, 3, 0.8, 0.8, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...COL_SLATE_700);
      doc.text(sanitizePdfText(wr.colorName), cx + 10, y + 4.2);
      cx += wireCols[3].w;

      doc.setFont('courier', wr.currentAmps > 0.0005 ? 'bold' : 'normal');
      doc.setTextColor(...(wr.isOverheating ? COL_RED : wr.currentAmps > 0.0005 ? COL_SKY_DARK : COL_SLATE_500));
      doc.text(wr.currentText, cx + wireCols[4].w - 2.5, y + 4.2, { align: 'right' });

      y += 6.2;
    });
  }

  // ==========================================================================
  // PAGE 3 — BILL OF MATERIALS (BOM), MEASUREMENTS & FORMULAS
  // ==========================================================================
  doc.addPage();
  y = HEADER_BOTTOM + 3;
  y = drawSectionHeading('5', `Bill of Materials (BOM) — Est. Cost (${options.currency})`, y);

  const bomCols = [
    { label: '#', w: 8, align: 'center' as const },
    { label: 'Component & IDs', w: 42, align: 'left' as const },
    { label: 'Qty', w: 10, align: 'center' as const },
    { label: 'Exact Value / Spec', w: 50, align: 'left' as const },
    { label: 'IEC Color Bands', w: 34, align: 'center' as const },
    { label: 'Unit', w: 18, align: 'right' as const },
    { label: 'Total', w: 20, align: 'right' as const },
  ];

  const drawBomHeader = (hy: number): number => {
    doc.setFillColor(...COL_NAVY);
    doc.rect(MARGIN_L, hy, CONTENT_W, 7.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(255, 255, 255);
    let cx = MARGIN_L;
    for (const c of bomCols) {
      const tx = c.align === 'center' ? cx + c.w / 2 : c.align === 'right' ? cx + c.w - 2 : cx + 2;
      doc.text(c.label, tx, hy + 4.9, { align: c.align });
      cx += c.w;
    }
    return hy + 7.2;
  };

  y = drawBomHeader(y);
  data.bomRows.forEach((row, idx) => {
    const rowH = 8.4;
    if (y + rowH > FOOTER_TOP - 8) {
      doc.addPage();
      y = HEADER_BOTTOM + 4;
      y = drawBomHeader(y);
    }
    if (idx % 2 === 1) {
      doc.setFillColor(...COL_SLATE_50);
      doc.rect(MARGIN_L, y, CONTENT_W, rowH, 'F');
    }
    doc.setDrawColor(...COL_SLATE_200);
    doc.setLineWidth(0.2);
    doc.rect(MARGIN_L, y, CONTENT_W, rowH, 'S');

    let cx = MARGIN_L;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...COL_SLATE_500);
    doc.text(String(row.index), cx + bomCols[0].w / 2, y + 5.1, { align: 'center' });
    cx += bomCols[0].w;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...COL_SLATE_900);
    doc.text(sanitizePdfText(row.name).slice(0, 26), cx + 2, y + 3.6);
    doc.setFont('courier', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...COL_SKY_DARK);
    doc.text(sanitizePdfText(row.designators).slice(0, 28), cx + 2, y + 6.9);
    cx += bomCols[1].w;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...COL_SLATE_900);
    doc.text(String(row.quantity), cx + bomCols[2].w / 2, y + 5.1, { align: 'center' });
    cx += bomCols[2].w;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(...COL_SLATE_700);
    const specLines = doc.splitTextToSize(sanitizePdfText(row.spec), bomCols[3].w - 3) as string[];
    doc.text(specLines.slice(0, 2), cx + 1.8, specLines.length > 1 ? y + 3.4 : y + 5.1);
    cx += bomCols[3].w;

    // Visual IEC Resistor Color Band Pills!
    if (row.colorBands && row.colorBands.length === 4) {
      const pillW = 7;
      const pillH = 4.6;
      const gap = 1;
      const startX = cx + (bomCols[4].w - (pillW * 4 + gap * 3)) / 2;
      const py = y + (rowH - pillH) / 2;
      row.colorBands.forEach((b, bIdx) => {
        const bx = startX + bIdx * (pillW + gap);
        const bg = hexToRgb(b.hex);
        const fg = hexToRgb(b.textHex);
        doc.setFillColor(...bg);
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.18);
        doc.roundedRect(bx, py, pillW, pillH, 1, 1, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(4.9);
        doc.setTextColor(...fg);
        doc.text(b.label, bx + pillW / 2, py + 3.15, { align: 'center' });
      });
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(...COL_SLATE_500);
      doc.text('N/A', cx + bomCols[4].w / 2, y + 5.1, { align: 'center' });
    }
    cx += bomCols[4].w;

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...COL_SLATE_700);
    doc.text(sanitizePdfText(row.unitCostDisplay), cx + bomCols[5].w - 1.8, y + 5.1, { align: 'right' });
    cx += bomCols[5].w;

    doc.setFont('courier', 'bold');
    doc.setTextColor(...COL_SLATE_900);
    doc.text(sanitizePdfText(row.lineTotalDisplay), cx + bomCols[6].w - 1.8, y + 5.1, { align: 'right' });
    y += rowH;
  });

  // Grand Total row
  doc.setFillColor(...COL_SKY_LIGHT);
  doc.setDrawColor(...COL_SKY);
  doc.setLineWidth(0.35);
  doc.rect(MARGIN_L, y, CONTENT_W, 8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(...COL_NAVY);
  doc.text(
    `Estimated Hardware BOM Grand Total (${data.totalComponents} parts, approx. local market rates):`,
    MARGIN_L + 4,
    y + 5.2
  );
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...COL_SKY_DARK);
  doc.text(sanitizePdfText(data.bomGrandTotalDisplay), MARGIN_L + CONTENT_W - 2.5, y + 5.3, { align: 'right' });
  y += 14;

  // Live Simulation Measurements Table
  y = ensureSpace(y, 26);
  y = drawSectionHeading('6', 'Live Simulation Measurements & Rating Status', y);

  const measCols = [
    { label: 'Part', w: 48, align: 'left' as const },
    { label: 'Voltage (V)', w: 24, align: 'right' as const },
    { label: 'Current (mA)', w: 25, align: 'right' as const },
    { label: 'Power (mW)', w: 25, align: 'right' as const },
    { label: 'Status', w: 24, align: 'center' as const },
    { label: 'Notes', w: 36, align: 'left' as const },
  ];

  const drawMeasHeader = (hy: number): number => {
    doc.setFillColor(...COL_NAVY);
    doc.rect(MARGIN_L, hy, CONTENT_W, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(255, 255, 255);
    let cx = MARGIN_L;
    for (const c of measCols) {
      const tx = c.align === 'center' ? cx + c.w / 2 : c.align === 'right' ? cx + c.w - 2 : cx + 2;
      doc.text(c.label, tx, hy + 4.8, { align: c.align });
      cx += c.w;
    }
    return hy + 7;
  };

  y = drawMeasHeader(y);
  data.measurementRows.forEach((mr, idx) => {
    if (y + 6.8 > FOOTER_TOP - 2) {
      doc.addPage();
      y = HEADER_BOTTOM + 4;
      y = drawMeasHeader(y);
    }
    if (idx % 2 === 1) {
      doc.setFillColor(...COL_SLATE_50);
      doc.rect(MARGIN_L, y, CONTENT_W, 6.6, 'F');
    }
    doc.setDrawColor(...COL_SLATE_200);
    doc.setLineWidth(0.2);
    doc.rect(MARGIN_L, y, CONTENT_W, 6.6, 'S');

    let cx = MARGIN_L;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...COL_SLATE_900);
    doc.text(sanitizePdfText(`${mr.designator} - ${mr.name}`).slice(0, 30), cx + 2, y + 4.4);
    cx += measCols[0].w;

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.3);
    doc.text(mr.nodeVoltageV, cx + measCols[1].w - 2, y + 4.4, { align: 'right' });
    cx += measCols[1].w;

    doc.text(mr.branchCurrentMa, cx + measCols[2].w - 2, y + 4.4, { align: 'right' });
    cx += measCols[2].w;

    doc.text(mr.powerMw, cx + measCols[3].w - 2, y + 4.4, { align: 'right' });
    cx += measCols[3].w;

    const sc = statusColors(mr.status);
    doc.setFillColor(...sc.bg);
    doc.roundedRect(cx + 2, y + 1.2, measCols[4].w - 4, 4.2, 1.2, 1.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...sc.fg);
    doc.text(mr.status.toUpperCase(), cx + measCols[4].w / 2, y + 4.15, { align: 'center' });
    cx += measCols[4].w;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.7);
    doc.setTextColor(...COL_SLATE_700);
    doc.text(sanitizePdfText(mr.notes).slice(0, 26), cx + 2, y + 4.4);
    y += 6.6;
  });

  y += 6;

  // Key Formulas Used (with substituted live values)
  y = ensureSpace(y, 26);
  y = drawSectionHeading('7', 'Key Formulas & Substituted Circuit Calculations', y);

  data.formulas.forEach((f) => {
    y = ensureSpace(y, 17);
    doc.setFillColor(...COL_SLATE_50);
    doc.setDrawColor(...COL_SLATE_200);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN_L, y, CONTENT_W, 14, 1.5, 1.5, 'FD');
    doc.setFillColor(...COL_SKY);
    doc.rect(MARGIN_L, y, 1.6, 14, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...COL_NAVY);
    doc.text(sanitizePdfText(f.title), MARGIN_L + 4.5, y + 4.8);

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...COL_SKY_DARK);
    doc.text(sanitizePdfText(f.equation), MARGIN_L + CONTENT_W - 4, y + 4.8, { align: 'right' });

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...COL_SLATE_700);
    doc.text(
      sanitizePdfText(`${f.substituted}   =>   ${f.result}`),
      MARGIN_L + 4.5,
      y + 10.6
    );
    y += 16.2;
  });

  // ==========================================================================
  // PAGE 4 — OBSERVATION TABLE, TRUTH TABLE & SAFETY CHECKLIST
  // ==========================================================================
  doc.addPage();
  y = HEADER_BOTTOM + 3;
  y = drawSectionHeading('8', 'Observation Table (Simulation & Manual Lab Readings)', y);

  y = drawWrappedText(
    'Trial 1 is auto-populated from the ElectroLab live MNA simulation. Use the blank rows below during your physical breadboard practical to record multimeter readings and compute error percentage.',
    MARGIN_L + 1,
    y,
    CONTENT_W - 2,
    8.1,
    4,
    COL_SLATE_500,
    'italic'
  );
  y += 2;

  const obsCols = [
    { label: 'Trial', w: 28, align: 'left' as const },
    { label: 'Supply V (V)', w: 27, align: 'center' as const },
    { label: 'Current I (mA)', w: 28, align: 'center' as const },
    { label: 'Output / Load V', w: 30, align: 'center' as const },
    { label: 'Power (mW)', w: 27, align: 'center' as const },
    { label: 'Remarks / Observation', w: 42, align: 'left' as const },
  ];

  doc.setFillColor(...COL_NAVY);
  doc.rect(MARGIN_L, y, CONTENT_W, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(255, 255, 255);
  let ocx = MARGIN_L;
  for (const c of obsCols) {
    const tx = c.align === 'center' ? ocx + c.w / 2 : ocx + 2.5;
    doc.text(c.label, tx, y + 5, { align: c.align });
    ocx += c.w;
  }
  y += 7.5;

  data.observationRows.forEach((tr) => {
    const rh = tr.isBlank ? 10.5 : 8.5;
    doc.setFillColor(...(tr.isBlank ? [255, 255, 255] as [number, number, number] : COL_SKY_LIGHT));
    doc.setDrawColor(...COL_SLATE_200);
    doc.rect(MARGIN_L, y, CONTENT_W, rh, 'FD');

    let cx = MARGIN_L;
    obsCols.forEach((c, ci) => {
      doc.line(cx, y, cx, y + rh);
      doc.setFont('helvetica', ci === 0 ? 'bold' : tr.isBlank ? 'normal' : 'bold');
      doc.setFontSize(tr.isBlank ? 7.4 : 7.8);
      doc.setTextColor(...(tr.isBlank ? COL_SLATE_500 : ci === 0 ? COL_SKY_DARK : COL_SLATE_900));
      const vals = [tr.trial, tr.supplyV, tr.measuredI, tr.outputV, tr.powerMw, tr.remarks];
      const txt = sanitizePdfText(vals[ci]);
      if (txt) {
        doc.text(
          txt,
          c.align === 'center' ? cx + c.w / 2 : cx + 2.5,
          y + rh / 2 + 1.2,
          { align: c.align }
        );
      }
      cx += c.w;
    });
    doc.line(MARGIN_L + CONTENT_W, y, MARGIN_L + CONTENT_W, y + rh);
    y += rh;
  });

  y += 8;

  // Conditional Truth Table(s) if logic gates present
  if (options.includeTruthTable && data.hasLogicGates && data.truthTables.length > 0) {
    y = ensureSpace(y, 35);
    y = drawSectionHeading('9', 'Boolean Expression & Complete Truth Table', y);

    for (const tt of data.truthTables) {
      const neededH = 18 + tt.rows.length * 6.5;
      y = ensureSpace(y, neededH);

      doc.setFillColor(...COL_SLATE_50);
      doc.setDrawColor(...COL_SLATE_200);
      doc.roundedRect(MARGIN_L, y, CONTENT_W, 11, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(...COL_NAVY);
      doc.text(sanitizePdfText(tt.title), MARGIN_L + 4, y + 4.8);
      doc.setFont('courier', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(...COL_SKY_DARK);
      doc.text(sanitizePdfText(tt.booleanExpression), MARGIN_L + CONTENT_W - 4, y + 5, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(...COL_SLATE_700);
      doc.text(sanitizePdfText(tt.description), MARGIN_L + 4, y + 9);
      y += 13;

      const allCols = [...tt.inputLabels, ...tt.outputLabels];
      const tColW = Math.min(28, CONTENT_W / allCols.length);
      const tTotalW = tColW * allCols.length;
      const startX = MARGIN_L + (CONTENT_W - tTotalW) / 2;

      // Header
      doc.setFillColor(...COL_NAVY);
      doc.rect(startX, y, tTotalW, 6.8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      allCols.forEach((lbl, i) => {
        doc.text(lbl, startX + i * tColW + tColW / 2, y + 4.6, { align: 'center' });
      });
      y += 6.8;

      tt.rows.forEach((r, ri) => {
        doc.setFillColor(...(ri % 2 === 1 ? COL_SLATE_50 : ([255, 255, 255] as [number, number, number])));
        doc.setDrawColor(...COL_SLATE_200);
        doc.rect(startX, y, tTotalW, 6.4, 'FD');
        const cells = [...r.inputs, ...r.outputs];
        cells.forEach((val, ci) => {
          const isOut = ci >= tt.inputLabels.length;
          doc.setFont('courier', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(...(isOut ? (val === 1 ? COL_GREEN : COL_RED) : COL_SLATE_900));
          doc.text(
            isOut ? `${val} (${val === 1 ? 'HIGH' : 'LOW'})` : String(val),
            startX + ci * tColW + tColW / 2,
            y + 4.4,
            { align: 'center' }
          );
        });
        y += 6.4;
      });
      y += 6;
    }
  }

  // Common Mistakes & Safety Checklist
  const safetyNum = options.includeTruthTable && data.hasLogicGates ? '10' : '9';
  y = ensureSpace(y, 28);
  y = drawSectionHeading(safetyNum, 'Common Mistakes & Practical Safety Checklist', y);

  data.safetyChecklist.forEach((item) => {
    const lines = doc.splitTextToSize(sanitizePdfText(item.text), CONTENT_W - 22) as string[];
    const boxH = Math.max(9, lines.length * 3.9 + 4.8);
    y = ensureSpace(y, boxH + 2);

    doc.setFillColor(...(item.critical ? COL_AMBER_BG : COL_SLATE_50));
    doc.setDrawColor(...(item.critical ? COL_AMBER : COL_SLATE_200));
    doc.setLineWidth(0.28);
    doc.roundedRect(MARGIN_L, y, CONTENT_W, boxH, 1.3, 1.3, 'FD');

    // Printable checkbox
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...COL_SLATE_700);
    doc.rect(MARGIN_L + 3.5, y + 2.6, 3.6, 3.6, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...(item.critical ? COL_AMBER : COL_NAVY));
    doc.text(
      sanitizePdfText(`${item.category}${item.critical ? ' [CRITICAL]' : ''}`),
      MARGIN_L + 9.5,
      y + 4.4
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...COL_SLATE_700);
    doc.text(lines, MARGIN_L + 9.5, y + 8.1);
    y += boxH + 2.2;
  });

  // ==========================================================================
  // PAGE 5 — PRACTICAL RESULT, CONCLUSION, VIVA QUESTIONS & SIGNATURES
  // ==========================================================================
  doc.addPage();
  y = HEADER_BOTTOM + 3;
  const resNum = options.includeTruthTable && data.hasLogicGates ? '11' : '10';
  y = drawSectionHeading(resNum, 'Practical Result & Conclusion', y);

  // Result Box
  const resLines = doc.splitTextToSize(sanitizePdfText(data.resultParagraph), CONTENT_W - 10) as string[];
  const resBoxH = resLines.length * 4.5 + 10;
  doc.setFillColor(...COL_GREEN_BG);
  doc.setDrawColor(...COL_GREEN);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN_L, y, CONTENT_W, resBoxH, 1.8, 1.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...COL_GREEN);
  doc.text('RESULT:', MARGIN_L + 4.5, y + 5.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(...COL_SLATE_900);
  doc.text(resLines, MARGIN_L + 4.5, y + 9.8);
  y += resBoxH + 4;

  // Conclusion Box
  const concLines = doc.splitTextToSize(sanitizePdfText(data.conclusionParagraph), CONTENT_W - 10) as string[];
  const concBoxH = concLines.length * 4.5 + 10;
  doc.setFillColor(...COL_SLATE_50);
  doc.setDrawColor(...COL_SKY);
  doc.roundedRect(MARGIN_L, y, CONTENT_W, concBoxH, 1.8, 1.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...COL_SKY_DARK);
  doc.text('CONCLUSION:', MARGIN_L + 4.5, y + 5.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(...COL_SLATE_700);
  doc.text(concLines, MARGIN_L + 4.5, y + 9.8);
  y += concBoxH + 7;

  // Viva Voce Questions
  if (options.includeVivaQuestions && data.vivaQuestions.length > 0) {
    const vivaNum = String(Number(resNum) + 1);
    y = drawSectionHeading(vivaNum, 'Viva Voce Questions & Exam Preparation Answers', y);

    data.vivaQuestions.forEach((v, idx) => {
      const qLines = doc.splitTextToSize(sanitizePdfText(`Q${idx + 1}. ${v.question}`), CONTENT_W - 9) as string[];
      const aLines = doc.splitTextToSize(sanitizePdfText(`Ans: ${v.answer}`), CONTENT_W - 11) as string[];
      const boxH = qLines.length * 4.2 + aLines.length * 3.9 + 6.5;
      y = ensureSpace(y, boxH + 3);

      doc.setFillColor(...(idx % 2 === 0 ? COL_SLATE_50 : ([255, 255, 255] as [number, number, number])));
      doc.setDrawColor(...COL_SLATE_200);
      doc.setLineWidth(0.25);
      doc.roundedRect(MARGIN_L, y, CONTENT_W, boxH, 1.4, 1.4, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...COL_NAVY);
      doc.text(qLines, MARGIN_L + 4.2, y + 4.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.9);
      doc.setTextColor(...COL_SLATE_700);
      doc.text(aLines, MARGIN_L + 6, y + 4.8 + qLines.length * 4.2 + 0.8);
      y += boxH + 2.6;
    });
  }

  // Bottom Signature Block (anchored cleanly near bottom of final page)
  const sigBlockH = 30;
  let sigY = Math.max(y + 10, FOOTER_TOP - sigBlockH - 6);
  if (sigY + sigBlockH > FOOTER_TOP - 2) {
    doc.addPage();
    sigY = FOOTER_TOP - sigBlockH - 6;
  }

  doc.setFillColor(...COL_SLATE_50);
  doc.setDrawColor(...COL_SLATE_200);
  doc.roundedRect(MARGIN_L, sigY, CONTENT_W, sigBlockH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...COL_SLATE_500);
  doc.text('CERTIFICATION & LABORATORY EVALUATION', MARGIN_L + 4, sigY + 5.2);

  const sigLabels = ['Student Signature', 'Faculty / Lab Instructor Signature', 'Grade / Remarks'];
  const colW = (CONTENT_W - 16) / 3;
  sigLabels.forEach((lbl, idx) => {
    const sx = MARGIN_L + 6 + idx * (colW + 2);
    doc.setDrawColor(...COL_SLATE_700);
    doc.setLineWidth(0.35);
    doc.line(sx, sigY + 21, sx + colW - 4, sigY + 21);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...COL_SLATE_900);
    doc.text(lbl, sx + (colW - 4) / 2, sigY + 25.5, { align: 'center' });
  });

  // ==========================================================================
  // STAMP RUNNING HEADER (Pages 2+) & FOOTER (All Pages) WITH PAGE X OF Y
  // ==========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    // Running header on pages 2+
    if (p > 1) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(...COL_SKY_DARK);
      doc.text('ELECTROLAB — CIRCUIT LAB REPORT', MARGIN_L, 11.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(...COL_SLATE_500);
      doc.text(
        sanitizePdfText(options.experimentTitle).slice(0, 56),
        PAGE_W - MARGIN_R,
        11.5,
        { align: 'right' }
      );

      doc.setDrawColor(...COL_SLATE_200);
      doc.setLineWidth(0.3);
      doc.line(MARGIN_L, 14, PAGE_W - MARGIN_R, 14);
    }

    // Running footer on all pages
    doc.setDrawColor(...COL_SLATE_200);
    doc.setLineWidth(0.3);
    doc.line(MARGIN_L, FOOTER_TOP, PAGE_W - MARGIN_R, FOOTER_TOP);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...COL_SLATE_500);
    doc.text('ElectroLab Virtual Electronics Lab', MARGIN_L, FOOTER_TOP + 5);

    const midText = options.studentName
      ? sanitizePdfText(`${options.studentName}${options.rollNumber ? ` (${options.rollNumber})` : ''}`)
      : sanitizePdfText(options.date || new Date().toLocaleDateString());
    doc.text(midText.slice(0, 44), PAGE_W / 2, FOOTER_TOP + 5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...COL_NAVY);
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN_R, FOOTER_TOP + 5, { align: 'right' });
  }

  return { doc, data, pageCount: totalPages };
}

/**
 * Generates and delivers the PDF via native Android FileProvider Share Sheet
 * on Capacitor, or clean Blob download on Web browsers.
 */
export async function exportLabReportPdf(
  components: CircuitComponent[],
  wires: CircuitWire[],
  simulation: SimulationResult,
  options: LabReportOptions,
  live3dSnapshotDataUrl?: string | null
): Promise<GeneratedPdfResult> {
  const { doc, pageCount } = await buildLabReportPdfDocument(
    components,
    wires,
    simulation,
    options,
    live3dSnapshotDataUrl
  );

  const fileName = sanitizeFileName(options.experimentTitle);
  const blob = doc.output('blob');

  if (Capacitor.isNativePlatform()) {
    try {
      const dataUri = doc.output('datauristring');
      const base64 = dataUri.split(',')[1] || '';
      const res = await NativePdfShare.sharePdf({
        base64,
        fileName,
        title: options.experimentTitle || 'ElectroLab Circuit Lab Report',
      });
      if (res?.success) {
        return {
          fileName,
          pageCount,
          sizeBytes: blob.size,
          sharedVia: 'capacitor_fileprovider',
        };
      }
    } catch (err) {
      console.warn('[pdfReportGenerator] Native FileProvider share failed, falling back to blob download:', err);
    }
  }

  // Clean web blob download
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return {
    fileName,
    pageCount,
    sizeBytes: blob.size,
    sharedVia: 'web_download',
  };
}

/**
 * Printable HTML fallback (`window.print()`) preserving full Unicode symbols
 */
export function openPrintableHtmlFallback(
  components: CircuitComponent[],
  wires: CircuitWire[],
  simulation: SimulationResult,
  options: LabReportOptions
): void {
  const data: LabReportData = analyzeCircuitForReport(components, wires, simulation, options);
  const schematicPng =
    options.includeSchematic && typeof document !== 'undefined'
      ? renderSchematicPng(components, wires, simulation, options.experimentTitle)
      : null;

  const esc = (s: string) =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${esc(options.experimentTitle)} — ElectroLab Lab Report</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; padding: 16px; line-height: 1.45; font-size: 9.8pt; }
  .bar { background: #0c2240; color: #fff; padding: 16px 20px; border-bottom: 4px solid #0284c7; border-radius: 6px; margin-bottom: 14px; }
  h1 { margin: 2px 0; font-size: 18pt; }
  h2 { font-size: 11pt; background: #f0f9ff; border-left: 4px solid #0284c7; padding: 5px 10px; margin: 16px 0 8px; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0; font-size: 8.6pt; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; }
  th { background: #0c2240; color: #fff; }
  .pill { display: inline-block; padding: 1px 5px; border-radius: 4px; font-size: 7pt; font-weight: bold; margin-right: 2px; border: 1px solid #94a3b8; }
  .actions { margin-bottom: 14px; display: flex; gap: 8px; }
  .btn { background: #0284c7; color: #fff; border: 0; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-weight: bold; }
  @media print { .actions { display: none; } body { padding: 0; } .pb { page-break-before: always; } }
</style>
</head>
<body>
  <div class="actions">
    <button class="btn" onclick="window.print()">Print / Save as PDF</button>
    <button class="btn" style="background:#475569" onclick="window.close()">Close</button>
  </div>
  <div class="bar">
    <div style="font-size:8pt;color:#7dd3fc;font-weight:bold">ELECTROLAB — CIRCUIT LAB REPORT</div>
    <h1>${esc(options.experimentTitle)}</h1>
    <div style="font-size:9pt;color:#e2e8f0">
      Student: ${esc(options.studentName || '________')} | Roll: ${esc(options.rollNumber || '________')} | ${esc(options.collegeName || '')} | Date: ${esc(options.date)}
    </div>
  </div>
  <h2>1. Aim / Objective</h2><p>${esc(options.objective)}</p>
  <h2>2. Theory & Working Principle</h2>${data.theoryParagraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
  ${schematicPng ? `<div class="pb"><h2>3. Schematic Diagram</h2><img src="${schematicPng}" style="width:100%;border:1px solid #cbd5e1;border-radius:6px" /></div>` : ''}
  <h2>4. Bill of Materials (BOM) — ${esc(options.currency)}</h2>
  <table><thead><tr><th>#</th><th>Component</th><th>Qty</th><th>Spec</th><th>Color Bands</th><th>Unit</th><th>Total</th></tr></thead>
  <tbody>${data.bomRows
    .map(
      (r) =>
        `<tr><td>${r.index}</td><td><b>${esc(r.name)}</b><br><small>${esc(r.designators)}</small></td><td>${r.quantity}</td><td>${esc(r.spec)}</td><td>${
          r.colorBands
            ? r.colorBands.map((b) => `<span class="pill" style="background:${b.hex};color:${b.textHex}">${b.label}</span>`).join('')
            : 'N/A'
        }</td><td>${esc(r.unitCostDisplay)}</td><td><b>${esc(r.lineTotalDisplay)}</b></td></tr>`
    )
    .join('')}
  <tr><td colspan="6" style="text-align:right"><b>Grand Total</b></td><td><b>${esc(data.bomGrandTotalDisplay)}</b></td></tr></tbody></table>
  <div class="pb"><h2>5. Result, Conclusion & Viva Questions</h2>
  <p><b>Result:</b> ${esc(data.resultParagraph)}</p><p><b>Conclusion:</b> ${esc(data.conclusionParagraph)}</p>
  ${data.vivaQuestions.map((v, i) => `<p><b>Q${i + 1}. ${esc(v.question)}</b><br>Ans: ${esc(v.answer)}</p>`).join('')}
  </div>
</body>
</html>`;

  const w = window.open('', '_blank');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  }
}
