export type WhiteboardElementType =
  | 'circle'
  | 'line'
  | 'arrow'
  | 'arc'
  | 'rect'
  | 'polygon'
  | 'curve'
  | 'point'
  | 'text'
  | 'formula';

export type WhiteboardPaletteKey =
  | 'ink'
  | 'forest'
  | 'terracotta'
  | 'blue'
  | 'amber'
  | 'muted';

export interface WBPoint {
  x: number;
  y: number;
}

export interface WhiteboardBaseElement {
  type: WhiteboardElementType;
  color?: WhiteboardPaletteKey;
  strokeWidth?: number;
  dashed?: boolean;
  fill?: string;
}

export interface WBCircleElement extends WhiteboardBaseElement {
  type: 'circle';
  cx: number;
  cy: number;
  r: number;
  label?: string;
}

export interface WBLineElement extends WhiteboardBaseElement {
  type: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label?: string;
}

export interface WBArrowElement extends WhiteboardBaseElement {
  type: 'arrow';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label?: string;
}

export interface WBArcElement extends WhiteboardBaseElement {
  type: 'arc';
  cx: number;
  cy: number;
  r: number;
  startDeg: number;
  endDeg: number;
}

export interface WBRectElement extends WhiteboardBaseElement {
  type: 'rect';
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

export interface WBPolygonElement extends WhiteboardBaseElement {
  type: 'polygon';
  points: WBPoint[];
}

export interface WBCurveElement extends WhiteboardBaseElement {
  type: 'curve';
  points: WBPoint[];
}

export interface WBPointElement extends WhiteboardBaseElement {
  type: 'point';
  x: number;
  y: number;
  label?: string;
}

export interface WBTextElement extends WhiteboardBaseElement {
  type: 'text';
  x: number;
  y: number;
  text: string;
  size?: number;
  align?: 'left' | 'center' | 'right';
  bold?: boolean;
}

export interface WBFormulaElement extends WhiteboardBaseElement {
  type: 'formula';
  x: number;
  y: number;
  text: string;
  size?: number;
  align?: 'left' | 'center' | 'right';
}

export type WhiteboardElement =
  | WBCircleElement
  | WBLineElement
  | WBArrowElement
  | WBArcElement
  | WBRectElement
  | WBPolygonElement
  | WBCurveElement
  | WBPointElement
  | WBTextElement
  | WBFormulaElement;

export interface WhiteboardStep {
  title: string;
  caption: string;
  formula?: string;
  elements: WhiteboardElement[];
}

export type SimulationKind =
  | 'circle_radius'
  | 'pythagoras'
  | 'quadratic'
  | 'ohms_law'
  | 'pendulum';

export interface WhiteboardScene {
  title: string;
  summary: string;
  subject: string;
  simulationKind?: SimulationKind;
  steps: WhiteboardStep[];
}

export type CircleGivenMode = 'radius' | 'diameter' | 'circumference' | 'area';
