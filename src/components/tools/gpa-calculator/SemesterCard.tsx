import React from "react";
import { Plus, Trash2 } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  calculateTotals,
  createCourse,
  formatGpa,
  parseNumber,
  type Course,
  type GradePoint,
  type Semester,
} from "./utils";

const NOT_GRADED = "__not-graded__";
const ROW_GRID =
  "grid grid-cols-[1fr_1fr_2.25rem] gap-2 sm:grid-cols-[1fr_8rem_6rem_2.25rem]";

interface SemesterCardProps {
  semester: Semester;
  grades: GradePoint[];
  onChange: (semester: Semester) => void;
  onRemove: () => void;
}

export default function SemesterCard({
  semester,
  grades,
  onChange,
  onRemove,
}: SemesterCardProps) {
  const totals = calculateTotals(semester.courses, grades);
  const semesterLabel = semester.name || "Untitled semester";

  const updateCourse = (id: string, changes: Partial<Course>) =>
    onChange({
      ...semester,
      courses: semester.courses.map((course) =>
        course.id === id ? { ...course, ...changes } : course,
      ),
    });

  return (
    <Card>
      <CardHeader className="flex-row items-center gap-2 space-y-0">
        <Input
          aria-label="Semester name"
          value={semester.name}
          placeholder="Semester name"
          onChange={(e) => onChange({ ...semester, name: e.target.value })}
          className="min-w-0 flex-1 font-semibold"
        />
        <Badge variant="secondary" className="shrink-0 whitespace-nowrap">
          GPA {formatGpa(totals.gpa)}
        </Badge>
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0"
          aria-label={`Remove ${semesterLabel}`}
          onClick={onRemove}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </CardHeader>

      <CardContent className="space-y-3">
        <div
          className={`${ROW_GRID} hidden text-sm text-muted-foreground sm:grid`}
          aria-hidden
        >
          <span>Course</span>
          <span>Grade</span>
          <span>Credits</span>
        </div>

        {semester.courses.map((course, index) => {
          const label = course.name || `Course ${index + 1}`;
          const knownGrade = grades.some((g) => g.label === course.grade);
          const invalidCredits =
            course.credits !== "" && parseNumber(course.credits) === null;

          return (
            <div key={course.id} className={ROW_GRID}>
              <Input
                aria-label={`Name of course ${index + 1}`}
                value={course.name}
                placeholder={`Course ${index + 1}`}
                onChange={(e) =>
                  updateCourse(course.id, { name: e.target.value })
                }
                className="col-span-3 sm:col-span-1"
              />
              <Select
                value={knownGrade ? course.grade : ""}
                onValueChange={(value) =>
                  updateCourse(course.id, {
                    grade: value === NOT_GRADED ? "" : value,
                  })
                }
              >
                <SelectTrigger aria-label={`Grade for ${label}`}>
                  <SelectValue placeholder="Grade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NOT_GRADED}>Not graded</SelectItem>
                  {grades.map((grade) => (
                    <SelectItem key={grade.label} value={grade.label}>
                      {grade.label} ({grade.points})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                aria-label={`Credits for ${label}`}
                aria-invalid={invalidCredits}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.5"
                value={course.credits}
                placeholder="Credits"
                onChange={(e) =>
                  updateCourse(course.id, { credits: e.target.value })
                }
                className={invalidCredits ? "border-destructive" : ""}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${label}`}
                onClick={() =>
                  onChange({
                    ...semester,
                    courses: semester.courses.filter((c) => c.id !== course.id),
                  })
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          );
        })}

        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            onChange({
              ...semester,
              courses: [...semester.courses, createCourse()],
            })
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          Add course
        </Button>
      </CardContent>
    </Card>
  );
}
