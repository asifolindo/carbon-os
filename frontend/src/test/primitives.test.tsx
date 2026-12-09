import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CodeBlockCard, EmptyState, MarkdownView, StatusBadge } from '../components/ui/Primitives';
import { formatClock, formatMinutes, formatStatusLabel, statusColorHex } from '../utils/formatters';

describe('Carbon OS Utilities & UI Primitives', () => {
  it('formats study minutes and timer clocks accurately', () => {
    expect(formatMinutes(0)).toBe('0m');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(120)).toBe('2h');
    expect(formatMinutes(135)).toBe('2h 15m');

    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(125)).toBe('02:05');
    expect(formatClock(3665)).toBe('01:01:05');
  });

  it('maps topic statuses to human labels and Hive Mind palette colors', () => {
    expect(formatStatusLabel('NotStarted')).toBe('Not Started');
    expect(formatStatusLabel('NeedsPractice')).toBe('Needs Practice');
    expect(formatStatusLabel('RevisionDue')).toBe('Revision Due');
    expect(statusColorHex('Mastered')).toBe('#5df0a8');
    expect(statusColorHex('Learning')).toBe('#38bdf8');
  });

  it('renders StatusBadge with manual override indicator', () => {
    render(<StatusBadge status="Mastered" manual />);
    expect(screen.getByText(/Mastered \(Manual\)/i)).toBeInTheDocument();
  });

  it('renders MarkdownView with headings, tables, and code blocks', () => {
    const md = `## SQL Views\n\n| Feature | Value |\n|---|---|\n| Storage | Virtual |\n\n\`\`\`sql\nSELECT * FROM vw_Test;\n\`\`\``;
    render(<MarkdownView content={md} />);
    expect(screen.getByText('SQL Views')).toBeInTheDocument();
    expect(screen.getByText('Virtual')).toBeInTheDocument();
    expect(screen.getByText(/SELECT \* FROM vw_Test/)).toBeInTheDocument();
  });

  it('renders CodeBlockCard and EmptyState cleanly', () => {
    render(
      <div>
        <CodeBlockCard code="const x: number = 42;" language="typescript" />
        <EmptyState title="Zero Items" description="Create your first item." />
      </div>
    );
    expect(screen.getByText('typescript')).toBeInTheDocument();
    expect(screen.getByText(/const x: number = 42/)).toBeInTheDocument();
    expect(screen.getByText('Zero Items')).toBeInTheDocument();
  });
});
