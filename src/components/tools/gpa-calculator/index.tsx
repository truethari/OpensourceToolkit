"use client";

import { toast } from "sonner";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, GraduationCap, Plus, RotateCcw, Trash2 } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import ToolsWrapper from "@/components/wrappers/ToolsWrapper";

import SemesterCard from "./SemesterCard";
import {
  calculateCumulative,
  calculateTarget,
  calculateTotals,
  createId,
  createInitialState,
  createSemester,
  CUSTOM_SCALE_ID,
  formatGpa,
  getGrades,
  getMaxPoints,
  parseNumber,
  parseSavedState,
  SCALES,
  STORAGE_KEY,
  toCustomGrades,
  type CustomGrade,
  type GpaState,
  type TargetResult,
} from "./utils";

function describeTarget(result: TargetResult, maxPoints: number): string {
  switch (result.status) {
    case "incomplete":
      return "Enter a target GPA and the credits you have left.";
    case "above-scale":
      return `The highest GPA on this scale is ${maxPoints}.`;
    case "secured":
      return "You will reach this target whatever grades you get next.";
    case "impossible":
      return `Out of reach with these credits. The best you can finish with is ${formatGpa(result.best)}.`;
    case "possible":
      return `You need an average of ${formatGpa(result.required)} over your remaining credits.`;
  }
}

export default function GpaCalculator() {
  // Null until saved data has been read, which only happens in the browser.
  const [state, setState] = useState<GpaState | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let saved: GpaState | null = null;
    try {
      saved = parseSavedState(window.localStorage.getItem(STORAGE_KEY));
    } catch (error) {
      console.error("Could not read saved GPA data:", error);
    }
    setState(saved ?? createInitialState());
  }, []);

  useEffect(() => {
    if (!state) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setSaveFailed(false);
    } catch (error) {
      console.error("Could not save GPA data:", error);
      setSaveFailed(true);
    }
  }, [state]);

  const update = useCallback(
    (change: (current: GpaState) => Partial<GpaState>) =>
      setState((current) =>
        current ? { ...current, ...change(current) } : current,
      ),
    [],
  );

  const results = useMemo(() => {
    if (!state) return null;
    const grades = getGrades(state);
    const maxPoints = getMaxPoints(grades);
    const cumulative = calculateCumulative(state, grades);
    const labels = new Set(grades.map((grade) => grade.label));
    return {
      grades,
      maxPoints,
      cumulative,
      target: calculateTarget(
        cumulative,
        state.targetGpa,
        state.remainingCredits,
        maxPoints,
      ),
      unknownGrades: state.semesters
        .flatMap((semester) => semester.courses)
        .filter((course) => course.grade && !labels.has(course.grade)).length,
    };
  }, [state]);

  if (!state || !results) {
    return (
      <ToolsWrapper>
        <Skeleton className="mx-auto h-40 max-w-xl" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-96" />
          <Skeleton className="h-96 lg:col-span-2" />
        </div>
      </ToolsWrapper>
    );
  }

  const { grades, maxPoints, cumulative, target, unknownGrades } = results;

  const previousGpa = parseNumber(state.previousGpa);
  const previousGpaTooHigh = previousGpa !== null && previousGpa > maxPoints;
  const previousIncomplete =
    (state.previousGpa === "") !== (state.previousCredits === "");

  const changeScale = (scaleId: string) =>
    update((current) => ({
      scaleId,
      // Start a custom scale from the one in use, so there is less to type.
      customGrades:
        scaleId === CUSTOM_SCALE_ID && current.customGrades.length === 0
          ? toCustomGrades(getGrades(current))
          : current.customGrades,
    }));

  const updateCustomGrade = (id: string, changes: Partial<CustomGrade>) =>
    update((current) => ({
      customGrades: current.customGrades.map((grade) =>
        grade.id === id ? { ...grade, ...changes } : grade,
      ),
    }));

  const removeSemester = (id: string) => {
    const index = state.semesters.findIndex((semester) => semester.id === id);
    const removed = state.semesters[index];
    if (!removed) return;
    update((current) => ({
      semesters: current.semesters.filter((semester) => semester.id !== id),
    }));
    toast.success(`${removed.name || "Semester"} removed`, {
      action: {
        label: "Undo",
        onClick: () =>
          update((current) => ({
            semesters: [
              ...current.semesters.slice(0, index),
              removed,
              ...current.semesters.slice(index),
            ],
          })),
      },
    });
  };

  const reset = () => {
    const previous = state;
    setState(createInitialState());
    toast.success("GPA calculator cleared", {
      action: { label: "Undo", onClick: () => setState(previous) },
    });
  };

  const copySummary = async () => {
    const lines = state.semesters.map((semester) => {
      const totals = calculateTotals(semester.courses, grades);
      return `${semester.name || "Untitled semester"}: ${formatGpa(totals.gpa)} (${totals.credits} credits)`;
    });
    lines.push(
      `Cumulative GPA: ${formatGpa(cumulative.gpa)} / ${maxPoints} (${cumulative.credits} credits)`,
    );
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast.success("GPA summary copied to clipboard");
    } catch (error) {
      console.error(error);
      toast.error("Failed to copy to clipboard");
    }
  };

  return (
    <ToolsWrapper>
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500 text-white">
          <GraduationCap className="h-8 w-8" />
        </div>
        <h1 className="mb-2 text-3xl font-bold sm:text-4xl">GPA Calculator</h1>
        <p className="text-lg text-muted-foreground">
          Work out your semester and cumulative GPA, and what you need to reach
          your target
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle>Cumulative GPA</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div aria-live="polite">
                <span className="text-5xl font-bold">
                  {formatGpa(cumulative.gpa)}
                </span>
                <span className="ml-2 text-muted-foreground">
                  / {maxPoints}
                </span>
                <p className="mt-1 text-sm text-muted-foreground">
                  {cumulative.credits} graded credits
                </p>
              </div>
              {unknownGrades > 0 && (
                <p className="text-sm text-destructive">
                  {unknownGrades}{" "}
                  {unknownGrades === 1 ? "course has a" : "courses have a"}{" "}
                  grade that isn&apos;t on this scale. Not counted.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={copySummary}>
                  <Copy className="mr-2 h-4 w-4" />
                  Copy summary
                </Button>
                <Button variant="outline" size="sm" onClick={reset}>
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Clear all
                </Button>
              </div>
              <p
                className={`text-sm ${saveFailed ? "text-destructive" : "text-muted-foreground"}`}
              >
                {saveFailed
                  ? "Your browser blocked saving, so these grades will be lost when you close this page."
                  : "Saved automatically in this browser only."}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Grading scale</CardTitle>
              <CardDescription>
                Universities differ, so check yours. Choose Custom to set your
                own points.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Select value={state.scaleId} onValueChange={changeScale}>
                <SelectTrigger aria-label="Grading scale">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCALES.map((scale) => (
                    <SelectItem key={scale.id} value={scale.id}>
                      {scale.name}
                    </SelectItem>
                  ))}
                  <SelectItem value={CUSTOM_SCALE_ID}>Custom</SelectItem>
                </SelectContent>
              </Select>

              {state.scaleId === CUSTOM_SCALE_ID && (
                <div className="space-y-2">
                  {state.customGrades.map((grade, index) => (
                    <div
                      key={grade.id}
                      className="grid grid-cols-[1fr_1fr_2.25rem] gap-2"
                    >
                      <Input
                        aria-label={`Grade ${index + 1} name`}
                        value={grade.label}
                        placeholder="Grade"
                        onChange={(e) =>
                          updateCustomGrade(grade.id, { label: e.target.value })
                        }
                      />
                      <Input
                        aria-label={`Grade ${index + 1} points`}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.1"
                        value={grade.points}
                        placeholder="Points"
                        onChange={(e) =>
                          updateCustomGrade(grade.id, {
                            points: e.target.value,
                          })
                        }
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove grade ${grade.label || index + 1}`}
                        onClick={() =>
                          update((current) => ({
                            customGrades: current.customGrades.filter(
                              (g) => g.id !== grade.id,
                            ),
                          }))
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      update((current) => ({
                        customGrades: [
                          ...current.customGrades,
                          { id: createId(), label: "", points: "" },
                        ],
                      }))
                    }
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Add grade
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Previous results</CardTitle>
              <CardDescription>
                Optional. Include earlier semesters without entering every
                course.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="previous-gpa">GPA so far</Label>
                  <Input
                    id="previous-gpa"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={state.previousGpa}
                    onChange={(e) =>
                      update(() => ({ previousGpa: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="previous-credits">Credits</Label>
                  <Input
                    id="previous-credits"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={state.previousCredits}
                    onChange={(e) =>
                      update(() => ({ previousCredits: e.target.value }))
                    }
                  />
                </div>
              </div>
              {(previousGpaTooHigh || previousIncomplete) && (
                <p className="text-sm text-destructive">
                  {previousGpaTooHigh
                    ? `Not counted: the highest GPA on this scale is ${maxPoints}.`
                    : "Not counted until you fill in both fields."}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Target GPA</CardTitle>
              <CardDescription>
                See the average you need from here.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="target-gpa">Target</Label>
                  <Input
                    id="target-gpa"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={state.targetGpa}
                    onChange={(e) =>
                      update(() => ({ targetGpa: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="remaining-credits">Credits left</Label>
                  <Input
                    id="remaining-credits"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={state.remainingCredits}
                    onChange={(e) =>
                      update(() => ({ remainingCredits: e.target.value }))
                    }
                  />
                </div>
              </div>
              <p className="text-sm" aria-live="polite">
                {describeTarget(target, maxPoints)}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          {state.semesters.map((semester) => (
            <SemesterCard
              key={semester.id}
              semester={semester}
              grades={grades}
              onChange={(next) =>
                update((current) => ({
                  semesters: current.semesters.map((s) =>
                    s.id === next.id ? next : s,
                  ),
                }))
              }
              onRemove={() => removeSemester(semester.id)}
            />
          ))}
          <Button
            onClick={() =>
              update((current) => ({
                semesters: [
                  ...current.semesters,
                  createSemester(current.semesters.length + 1),
                ],
              }))
            }
          >
            <Plus className="mr-2 h-4 w-4" />
            Add semester
          </Button>
        </div>
      </div>
    </ToolsWrapper>
  );
}
