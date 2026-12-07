import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { Workspace, Person } from '../src/domain/workspace';
import type { PersonFactProfile } from '../src/domain/personFacts';
import { PersonProfileView } from '../src/components/PersonProfileView';
import type { LoadPersonFactProfileRuntimeResult } from '../src/domain/personFactProfileRuntime';
import * as runtime from '../src/domain/personFactProfileRuntime';

describe('PersonProfileView Component', () => {
  const samplePerson: Person = {
    personId: 'person-alice',
    displayName: 'Alice'
  };

  const sampleWorkspace: Workspace = {
    people: [samplePerson],
    relationships: [],
    applications: []
  };

  it('renders loading state and then loads empty profile successfully', async () => {
    const mockLoad = vi.fn().mockResolvedValue({
      success: true,
      kind: 'empty',
      personId: 'person-alice',
      profile: { personId: 'person-alice', facts: {} }
    } satisfies LoadPersonFactProfileRuntimeResult);

    render(
      <PersonProfileView
        workspace={sampleWorkspace}
        person={samplePerson}
        onBack={vi.fn()}
        loadProfile={mockLoad}
      />
    );

    expect(screen.getByText('正在加载申请人档案...')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('申请人档案：Alice')).toBeInTheDocument();
    });

    expect(screen.getAllByText('尚未填写')).toHaveLength(3);
    expect(screen.getAllByRole('button', { name: '填写' })).toHaveLength(3);
  });

  it('renders existing populated profile values and provenance', async () => {
    const existingProfile: PersonFactProfile = {
      personId: 'person-alice',
      facts: {
        dateOfBirth: {
          date: '1992-05-18',
          lastConfirmedAt: '2026-08-01T10:00:00.000Z',
          sourceApplicationId: 'app-old-1'
        },
        email: {
          email: 'alice@example.com',
          lastConfirmedAt: '2026-08-01T10:00:00.000Z'
        },
        residentialAddress: {
          address: {
            addressLines: ['123 Queen Street', 'Apt 4B'],
            locality: 'Auckland',
            region: 'Auckland',
            postalCode: '1010',
            countryCodeOrName: 'NZ'
          },
          lastConfirmedAt: '2026-08-01T10:00:00.000Z'
        }
      }
    };

    const mockLoad = vi.fn().mockResolvedValue({
      success: true,
      kind: 'current',
      personId: 'person-alice',
      profile: existingProfile,
      savedProfile: {
        personId: 'person-alice',
        schemaVersion: 1,
        facts: existingProfile.facts,
        updatedAt: '2026-08-01T10:00:00.000Z'
      }
    } satisfies LoadPersonFactProfileRuntimeResult);

    render(
      <PersonProfileView
        workspace={sampleWorkspace}
        person={samplePerson}
        onBack={vi.fn()}
        loadProfile={mockLoad}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('1992-05-18')).toBeInTheDocument();
      expect(screen.getByText('alice@example.com')).toBeInTheDocument();
      expect(screen.getByText('123 Queen Street')).toBeInTheDocument();
      expect(screen.getByText('Apt 4B')).toBeInTheDocument();
      expect(screen.queryByText(/app-old-1/)).not.toBeInTheDocument();
      expect(screen.getAllByText(/确认时间：/)).toHaveLength(3);
    });

    expect(screen.getAllByRole('button', { name: '修改' })).toHaveLength(3);
    expect(screen.getAllByRole('button', { name: '清除' })).toHaveLength(3);
  });

  it('dateOfBirth save uses runtime helper, sets confirmation timestamp, and does not invent sourceApplicationId', async () => {
    const mockLoad = vi.fn().mockResolvedValue({
      success: true,
      kind: 'empty',
      personId: 'person-alice',
      profile: { personId: 'person-alice', facts: {} }
    } satisfies LoadPersonFactProfileRuntimeResult);

    const updateDobSpy = vi.spyOn(runtime, 'updateAndSaveDateOfBirth').mockImplementation(
      async (_ws, prof, input) => {
        return {
          success: true,
          profile: {
            ...prof,
            facts: {
              ...prof.facts,
              dateOfBirth: {
                date: input.date,
                lastConfirmedAt: input.lastConfirmedAt!,
                sourceApplicationId: input.sourceApplicationId
              }
            }
          },
          savedProfile: {
            personId: 'person-alice',
            schemaVersion: 1,
            facts: {},
            updatedAt: '2026-09-02T18:00:00.000Z'
          }
        };
      }
    );

    const explicitTimestamp = '2026-09-02T18:00:00.000Z';

    render(
      <PersonProfileView
        workspace={sampleWorkspace}
        person={samplePerson}
        onBack={vi.fn()}
        loadProfile={mockLoad}
        now={() => explicitTimestamp}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('申请人档案：Alice')).toBeInTheDocument();
    });

    // Click "填写" on DOB
    const fillButtons = screen.getAllByRole('button', { name: '填写' });
    fireEvent.click(fillButtons[0]);

    const dobInput = screen.getByPlaceholderText('例如 1995-06-15');
    fireEvent.change(dobInput, { target: { value: '1995-06-15' } });

    fireEvent.click(screen.getByRole('button', { name: '保存确认' }));

    await waitFor(() => {
      expect(updateDobSpy).toHaveBeenCalled();
    });

    const passedInput = updateDobSpy.mock.calls[0][2];
    expect(passedInput.date).toBe('1995-06-15');
    expect(passedInput.lastConfirmedAt).toBe(explicitTimestamp);
    expect(passedInput.sourceApplicationId).toBeUndefined(); // profile save does NOT invent sourceApplicationId

    updateDobSpy.mockRestore();
  });

  it('email save uses runtime helper and sets explicit confirmation timestamp', async () => {
    const mockLoad = vi.fn().mockResolvedValue({
      success: true,
      kind: 'empty',
      personId: 'person-alice',
      profile: { personId: 'person-alice', facts: {} }
    } satisfies LoadPersonFactProfileRuntimeResult);

    const updateEmailSpy = vi.spyOn(runtime, 'updateAndSaveEmail').mockImplementation(
      async (_ws, prof, input) => {
        return {
          success: true,
          profile: {
            ...prof,
            facts: {
              ...prof.facts,
              email: {
                email: input.email,
                lastConfirmedAt: input.lastConfirmedAt!
              }
            }
          },
          savedProfile: {
            personId: 'person-alice',
            schemaVersion: 1,
            facts: {},
            updatedAt: '2026-09-02T18:10:00.000Z'
          }
        };
      }
    );

    const explicitTimestamp = '2026-09-02T18:10:00.000Z';

    render(
      <PersonProfileView
        workspace={sampleWorkspace}
        person={samplePerson}
        onBack={vi.fn()}
        loadProfile={mockLoad}
        now={() => explicitTimestamp}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('申请人档案：Alice')).toBeInTheDocument();
    });

    // Click "填写" on Email (second fact)
    const fillButtons = screen.getAllByRole('button', { name: '填写' });
    fireEvent.click(fillButtons[1]);

    const emailInput = screen.getByPlaceholderText('例如 applicant@example.com');
    fireEvent.change(emailInput, { target: { value: 'alice.new@example.com' } });

    fireEvent.click(screen.getByRole('button', { name: '保存确认' }));

    await waitFor(() => {
      expect(updateEmailSpy).toHaveBeenCalled();
    });

    const passedInput = updateEmailSpy.mock.calls[0][2];
    expect(passedInput.email).toBe('alice.new@example.com');
    expect(passedInput.lastConfirmedAt).toBe(explicitTimestamp);
    expect(passedInput.sourceApplicationId).toBeUndefined();

    updateEmailSpy.mockRestore();
  });

  it('structured residentialAddress saves correctly without flattening', async () => {
    const mockLoad = vi.fn().mockResolvedValue({
      success: true,
      kind: 'empty',
      personId: 'person-alice',
      profile: { personId: 'person-alice', facts: {} }
    } satisfies LoadPersonFactProfileRuntimeResult);

    const updateAddrSpy = vi.spyOn(runtime, 'updateAndSaveResidentialAddress').mockImplementation(
      async (_ws, prof, input) => {
        return {
          success: true,
          profile: {
            ...prof,
            facts: {
              ...prof.facts,
              residentialAddress: {
                address: input.address,
                lastConfirmedAt: input.lastConfirmedAt!
              }
            }
          },
          savedProfile: {
            personId: 'person-alice',
            schemaVersion: 1,
            facts: {},
            updatedAt: '2026-09-02T18:20:00.000Z'
          }
        };
      }
    );

    render(
      <PersonProfileView
        workspace={sampleWorkspace}
        person={samplePerson}
        onBack={vi.fn()}
        loadProfile={mockLoad}
        now={() => '2026-09-02T18:20:00.000Z'}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('申请人档案：Alice')).toBeInTheDocument();
    });

    // Click "填写" on address (third fact)
    const fillButtons = screen.getAllByRole('button', { name: '填写' });
    fireEvent.click(fillButtons[2]);

    const textarea = screen.getByPlaceholderText('街道、门牌、公寓单元等');
    fireEvent.change(textarea, { target: { value: 'Line 1\nLine 2' } });

    const countryInput = screen.getByPlaceholderText('如 NZ 或 New Zealand');
    fireEvent.change(countryInput, { target: { value: 'NZ' } });

    fireEvent.click(screen.getByRole('button', { name: '保存确认' }));

    await waitFor(() => {
      expect(updateAddrSpy).toHaveBeenCalled();
    });

    const passedAddr = updateAddrSpy.mock.calls[0][2].address;
    expect(passedAddr.addressLines).toEqual(['Line 1', 'Line 2']);
    expect(passedAddr.countryCodeOrName).toBe('NZ');
    expect(typeof passedAddr).toBe('object');

    updateAddrSpy.mockRestore();
  });

  it('validation failure does not persist and displays domain error message', async () => {
    const mockLoad = vi.fn().mockResolvedValue({
      success: true,
      kind: 'empty',
      personId: 'person-alice',
      profile: { personId: 'person-alice', facts: {} }
    } satisfies LoadPersonFactProfileRuntimeResult);

    const updateDobSpy = vi.spyOn(runtime, 'updateAndSaveDateOfBirth').mockResolvedValue({
      success: false,
      error: 'date must be a valid real YYYY-MM-DD date.'
    });

    render(
      <PersonProfileView
        workspace={sampleWorkspace}
        person={samplePerson}
        onBack={vi.fn()}
        loadProfile={mockLoad}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('申请人档案：Alice')).toBeInTheDocument();
    });

    const fillButtons = screen.getAllByRole('button', { name: '填写' });
    fireEvent.click(fillButtons[0]);

    const dobInput = screen.getByPlaceholderText('例如 1995-06-15');
    fireEvent.change(dobInput, { target: { value: 'not-a-date' } });

    fireEvent.click(screen.getByRole('button', { name: '保存确认' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('date must be a valid real YYYY-MM-DD date.');
    });

    updateDobSpy.mockRestore();
  });

  it('clear removes only target fact and preserves other facts', async () => {
    const initialProfile: PersonFactProfile = {
      personId: 'person-alice',
      facts: {
        dateOfBirth: {
          date: '1990-01-01',
          lastConfirmedAt: '2026-08-01T00:00:00.000Z'
        },
        email: {
          email: 'alice@example.com',
          lastConfirmedAt: '2026-08-01T00:00:00.000Z'
        }
      }
    };

    const mockLoad = vi.fn().mockResolvedValue({
      success: true,
      kind: 'current',
      personId: 'person-alice',
      profile: initialProfile,
      savedProfile: {
        personId: 'person-alice',
        schemaVersion: 1,
        facts: initialProfile.facts,
        updatedAt: '2026-08-01T00:00:00.000Z'
      }
    } satisfies LoadPersonFactProfileRuntimeResult);

    const clearSpy = vi.spyOn(runtime, 'clearAndSaveFact').mockImplementation(
      async (_ws, prof, factKey) => {
        const nextFacts = { ...prof.facts };
        delete nextFacts[factKey];
        return {
          success: true,
          profile: { ...prof, facts: nextFacts },
          savedProfile: {
            personId: 'person-alice',
            schemaVersion: 1,
            facts: nextFacts,
            updatedAt: '2026-09-02T18:30:00.000Z'
          }
        };
      }
    );

    render(
      <PersonProfileView
        workspace={sampleWorkspace}
        person={samplePerson}
        onBack={vi.fn()}
        loadProfile={mockLoad}
        expectedRestoreGeneration={0}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('1990-01-01')).toBeInTheDocument();
      expect(screen.getByText('alice@example.com')).toBeInTheDocument();
    });

    // Click "清除" on email (second clear button)
    const clearButtons = screen.getAllByRole('button', { name: '清除' });
    fireEvent.click(clearButtons[1]);

    await waitFor(() => {
      expect(clearSpy).toHaveBeenCalledWith(sampleWorkspace, initialProfile, 'email', {
        expectedRestoreGeneration: 0
      });
    });

    // Email cleared to 尚未填写, but DOB still 1990-01-01
    await waitFor(() => {
      expect(screen.getByText('1990-01-01')).toBeInTheDocument();
    });

    clearSpy.mockRestore();
  });

  it('future/invalid/storage error fails closed and does not render editable empty profile', async () => {
    const futureLoad = vi.fn().mockResolvedValue({
      success: false,
      kind: 'future',
      personId: 'person-alice',
      schemaVersion: 99,
      rawData: {}
    } satisfies LoadPersonFactProfileRuntimeResult);

    render(
      <PersonProfileView
        workspace={sampleWorkspace}
        person={samplePerson}
        onBack={vi.fn()}
        loadProfile={futureLoad}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/较新版本/);
    });

    expect(screen.queryByText('出生日期 (Date of Birth)')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '填写' })).not.toBeInTheDocument();
  });
});
