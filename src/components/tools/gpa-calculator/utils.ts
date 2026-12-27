export interface GradePoint {
  label: string;
  points: number;
}

export interface CustomGrade {
  id: string;
  label: string;
  points: string;
}

export interface Course {
  id: string;
  name: string;
  /** Grade label, or "" while the course has not been graded. */
  grade: string;
  credits: string;
}

export interface Semester {
  id: string;
  name: string;
  courses: Course[];
}

export interface GpaState {
  version: 1;
  scaleId: string;
  customGrades: CustomGrade[];
  semesters: Semester[];
  previousGpa: string;
  previousCredits: string;
  targetGpa: string;
  remainingCredits: string;
}

export interface GpaTotals {
  gpa: number | null;
  credits: number;
  points: number;
}

export type TargetResult =
  | { status: "incomplete" }
  | { status: "above-scale" }
  | { status: "secured" }
  | { status: "impossible"; best: number }
  | { status: "possible"; required: number };

export const STORAGE_KEY = "opensource-toolkit-gpa-calculator";
export const CUSTOM_SCALE_ID = "custom";

const FOUR_POINT_GRADES: GradePoint[] = [
  { label: "A+", points: 4 },
  { label: "A", points: 4 },
  { label: "A-", points: 3.7 },
  { label: "B+", points: 3.3 },
  { label: "B", points: 3 },
  { label: "B-", points: 2.7 },
  { label: "C+", points: 2.3 },
  { label: "C", points: 2 },
  { label: "C-", points: 1.7 },
  { label: "D+", points: 1.3 },
  { label: "D", points: 1 },
  { label: "D-", points: 0.7 },
  { label: "E", points: 0 },
  { label: "F", points: 0 },
];

export const SCALES: { id: string; name: string; grades: GradePoint[] }[] = [
  { id: "4.0", name: "4.0 scale (A+ = 4.0)", grades: FOUR_POINT_GRADES },
  {
    id: "4.3",
    name: "4.3 scale (A+ = 4.3)",
    grades: FOUR_POINT_GRADES.map((grade) =>
      grade.label === "A+" ? { ...grade, points: 4.3 } : grade,
    ),
  },
  {
    id: "5.0",
    name: "5.0 scale (A = 5)",
    grades: [
      { label: "A", points: 5 },
      { label: "B", points: 4 },
      { label: "C", points: 3 },
      { label: "D", points: 2 },
      { label: "E", points: 1 },
      { label: "F", points: 0 },
    ],
  },
  {
    id: "10",
    name: "10-point scale (O = 10)",
    grades: [
      { label: "O", points: 10 },
      { label: "A+", points: 9 },
      { label: "A", points: 8 },
      { label: "B+", points: 7 },
      { label: "B", points: 6 },
      { label: "C", points: 5 },
      { label: "P", points: 4 },
      { label: "F", points: 0 },
    ],
  },
];

export const createId = () => Math.random().toString(36).slice(2, 11);

export const createCourse = (): Course => ({
  id: createId(),
  name: "",
  grade: "",
  credits: "3",
});

export const createSemester = (number: number): Semester => ({
  id: createId(),
  name: `Semester ${number}`,
  courses: Array.from({ length: 4 }, createCourse),
});

export const toCustomGrades = (grades: GradePoint[]): CustomGrade[] =>
  grades.map((grade) => ({
    id: createId(),
    label: grade.label,
    points: String(grade.points),
  }));

export const createInitialState = (): GpaState => ({
  version: 1,
  scaleId: "4.0",
  customGrades: [],
  semesters: [createSemester(1)],
  previousGpa: "",
  previousCredits: "",
  targetGpa: "",
  remainingCredits: "",
});

/** Parses a non-negative number, returning null for anything else. */
export function parseNumber(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** Grades usable for the current scale; blank, invalid or repeated custom rows are dropped. */
export function getGrades(
  state: Pick<GpaState, "scaleId" | "customGrades">,
): GradePoint[] {
  if (state.scaleId !== CUSTOM_SCALE_ID) {
    return (SCALES.find((scale) => scale.id === state.scaleId) ?? SCALES[0])
      .grades;
  }

  const seen = new Set<string>();
  const grades: GradePoint[] = [];
  for (const row of state.customGrades) {
    const label = row.label.trim();
    const points = parseNumber(row.points);
    if (!label || points === null || seen.has(label)) continue;
    seen.add(label);
    grades.push({ label, points });
  }
  return grades;
}

export const getMaxPoints = (grades: GradePoint[]) =>
  grades.reduce((max, grade) => Math.max(max, grade.points), 0);

const toTotals = (points: number, credits: number): GpaTotals => ({
  points,
  credits,
  gpa: credits > 0 ? points / credits : null,
});

/** Credit-weighted GPA. Ungraded and zero-credit courses are ignored. */
export function calculateTotals(
  courses: Course[],
  grades: GradePoint[],
): GpaTotals {
  const lookup = new Map(grades.map((grade) => [grade.label, grade.points]));
  let points = 0;
  let credits = 0;
  for (const course of courses) {
    const gradePoints = lookup.get(course.grade);
    const courseCredits = parseNumber(course.credits);
    if (gradePoints === undefined || !courseCredits) continue;
    points += gradePoints * courseCredits;
    credits += courseCredits;
  }
  return toTotals(points, credits);
}

/** Overall GPA, including results from before the listed semesters. */
export function calculateCumulative(
  state: GpaState,
  grades: GradePoint[],
): GpaTotals {
  const listed = calculateTotals(
    state.semesters.flatMap((semester) => semester.courses),
    grades,
  );
  const previousGpa = parseNumber(state.previousGpa);
  const previousCredits = parseNumber(state.previousCredits);
  if (
    previousGpa === null ||
    !previousCredits ||
    previousGpa > getMaxPoints(grades)
  ) {
    return listed;
  }
  return toTotals(
    listed.points + previousGpa * previousCredits,
    listed.credits + previousCredits,
  );
}

/** Average needed over the remaining credits to finish on the target GPA. */
export function calculateTarget(
  current: GpaTotals,
  targetGpa: string,
  remainingCredits: string,
  maxPoints: number,
): TargetResult {
  const target = parseNumber(targetGpa);
  const remaining = parseNumber(remainingCredits);
  if (target === null || !remaining) return { status: "incomplete" };
  if (target > maxPoints) return { status: "above-scale" };

  const totalCredits = current.credits + remaining;
  const required = (target * totalCredits - current.points) / remaining;
  const tolerance = 1e-9;
  if (required <= tolerance) return { status: "secured" };
  if (required > maxPoints + tolerance) {
    return {
      status: "impossible",
      best: (current.points + maxPoints * remaining) / totalCredits,
    };
  }
  return { status: "possible", required };
}

/** Two decimals, nudged so binary fractions such as 3.665 round up as expected. */
export const formatGpa = (gpa: number | null) =>
  gpa === null ? "–" : (Math.round((gpa + 1e-9) * 100) / 100).toFixed(2);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown) => (typeof value === "string" ? value : "");

const records = (value: unknown) =>
  Array.isArray(value) ? value.filter(isRecord) : [];

/** Rebuilds saved state field by field so damaged storage can't crash the page. */
export function parseSavedState(raw: string | null): GpaState | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(data) || data.version !== 1 || !Array.isArray(data.semesters)) {
    return null;
  }

  const scaleId = text(data.scaleId);
  return {
    version: 1,
    scaleId:
      scaleId === CUSTOM_SCALE_ID || SCALES.some((s) => s.id === scaleId)
        ? scaleId
        : SCALES[0].id,
    customGrades: records(data.customGrades).map((row) => ({
      id: text(row.id) || createId(),
      label: text(row.label),
      points: text(row.points),
    })),
    semesters: records(data.semesters).map((semester) => ({
      id: text(semester.id) || createId(),
      name: text(semester.name),
      courses: records(semester.courses).map((course) => ({
        id: text(course.id) || createId(),
        name: text(course.name),
        grade: text(course.grade),
        credits: text(course.credits),
      })),
    })),
    previousGpa: text(data.previousGpa),
    previousCredits: text(data.previousCredits),
    targetGpa: text(data.targetGpa),
    remainingCredits: text(data.remainingCredits),
  };
}
