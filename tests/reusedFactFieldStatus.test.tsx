import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { ReusedFactStates } from '../src/domain/applicationFactMaterialization';
import { ReusedFactFieldStatus } from '../src/components/ReusedFactFieldStatus';

describe('ReusedFactFieldStatus Component', () => {
  const sampleReusedStates: ReusedFactStates = {
    'applicant.dateOfBirth': {
      applicationPath: 'applicant.dateOfBirth',
      factKey: 'dateOfBirth',
      reusePolicy: 'safe_reuse',
      lastConfirmedAt: '2026-08-01T10:00:00.000Z',
      sourceApplicationId: 'app-source-1'
    },
    'applicant.email': {
      applicationPath: 'applicant.email',
      factKey: 'email',
      reusePolicy: 'confirm_reuse',
      status: 'pending_confirmation',
      lastConfirmedAt: '2026-08-01T10:00:00.000Z',
      sourceApplicationId: 'app-source-2'
    },
    'applicant.address': {
      applicationPath: 'applicant.address',
      factKey: 'residentialAddress',
      reusePolicy: 'confirm_reuse',
      status: 'confirmed',
      lastConfirmedAt: '2026-08-01T10:00:00.000Z',
      confirmedAt: '2026-09-02T12:00:00.000Z',
      sourceApplicationId: 'app-source-3'
    }
  };

  it('renders nothing when there is no reuse state for field', () => {
    const { container } = render(
      <ReusedFactFieldStatus
        applicationPath="applicant.unboundField"
        reusedFactStates={sampleReusedStates}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('safe_reuse renders "来自个人资料" and does NOT render confirm button', () => {
    render(
      <ReusedFactFieldStatus
        applicationPath="applicant.dateOfBirth"
        reusedFactStates={sampleReusedStates}
        onConfirm={vi.fn()}
      />
    );

    expect(screen.getByText('来自个人资料')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '确认信息' })).not.toBeInTheDocument();
  });

  it('confirm_reuse pending renders "来自个人资料 · 待确认" and explicit confirm button', () => {
    render(
      <ReusedFactFieldStatus
        applicationPath="applicant.email"
        reusedFactStates={sampleReusedStates}
        onConfirm={vi.fn()}
      />
    );

    expect(screen.getByText('来自个人资料 · 待确认')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '确认信息' })).toBeInTheDocument();
  });

  it('confirm_reuse confirmed renders "已在本申请确认" and does NOT render confirm button', () => {
    render(
      <ReusedFactFieldStatus
        applicationPath="applicant.address"
        reusedFactStates={sampleReusedStates}
        onConfirm={vi.fn()}
      />
    );

    expect(screen.getByText('已在本申请确认')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '确认信息' })).not.toBeInTheDocument();
  });

  it('clicking confirm action calls onConfirm with explicit timestamp', () => {
    const mockConfirm = vi.fn();
    const explicitTimestamp = '2026-09-02T19:00:00.000Z';

    render(
      <ReusedFactFieldStatus
        applicationPath="applicant.email"
        reusedFactStates={sampleReusedStates}
        onConfirm={mockConfirm}
        now={() => explicitTimestamp}
      />
    );

    const confirmBtn = screen.getByRole('button', { name: '确认信息' });
    fireEvent.click(confirmBtn);

    expect(mockConfirm).toHaveBeenCalledTimes(1);
    expect(mockConfirm).toHaveBeenCalledWith(explicitTimestamp);
  });

  it('disabled prop disables confirm button', () => {
    const mockConfirm = vi.fn();

    render(
      <ReusedFactFieldStatus
        applicationPath="applicant.email"
        reusedFactStates={sampleReusedStates}
        onConfirm={mockConfirm}
        disabled={true}
      />
    );

    const confirmBtn = screen.getByRole('button', { name: '确认信息' });
    expect(confirmBtn).toBeDisabled();

    fireEvent.click(confirmBtn);
    expect(mockConfirm).not.toHaveBeenCalled();
  });

  it('renders optional onViewProfile button when provided', () => {
    const mockViewProfile = vi.fn();

    render(
      <ReusedFactFieldStatus
        applicationPath="applicant.email"
        reusedFactStates={sampleReusedStates}
        onViewProfile={mockViewProfile}
      />
    );

    const profileBtn = screen.getByRole('button', { name: '查看个人资料' });
    expect(profileBtn).toBeInTheDocument();

    fireEvent.click(profileBtn);
    expect(mockViewProfile).toHaveBeenCalledTimes(1);
  });

  it('does not render internal IDs, paths, or enum values in the DOM text or attributes', () => {
    const { container } = render(
      <ReusedFactFieldStatus
        applicationPath="applicant.email"
        reusedFactStates={sampleReusedStates}
        onConfirm={vi.fn()}
      />
    );

    const textContent = container.textContent ?? '';
    expect(textContent).not.toMatch(/applicant\.email/);
    expect(textContent).not.toMatch(/confirm_reuse/);
    expect(textContent).not.toMatch(/pending_confirmation/);
    expect(textContent).not.toMatch(/app-source-2/);
    expect(textContent).not.toMatch(/email/i);

    // Verify raw domain enum values are NOT exposed as DOM attributes
    expect(container.querySelector('[data-status-kind]')).toBeNull();
  });
});
