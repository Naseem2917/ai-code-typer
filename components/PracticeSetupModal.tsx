import React, { useState, useEffect, useRef, useContext } from 'react';
import { AppContext } from '../context/AppContext';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { SegmentedControl } from './ui/SegmentedControl';
import { Select } from './ui/Select';
import { UploadIcon } from './icons/UploadIcon';
import { Wand2, Upload } from 'lucide-react';
import { SnippetLength, SnippetLevel, Language, PracticeMode, ContentType } from '../types';
import { SUPPORTED_LANGUAGES } from '../constants';
import { useAccessKey } from '../hooks/useAccessKey';

interface PracticeSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStart: (length: SnippetLength | null, level: SnippetLevel | null, customCode?: string | null, mode?: PracticeMode, contentTypes?: ContentType[]) => void;
  variant?: 'default' | 'targeted';
}

const lengthOptions: { label: string, value: SnippetLength }[] = [
  { label: 'Short', value: 'short' },
  { label: 'Medium', value: 'medium' },
  { label: 'Long', value: 'long' },
];

const levelOptions: { label: string, value: SnippetLevel }[] = [
  { label: 'Basic', value: 'easy' },
  { label: 'Standard', value: 'medium' },
  { label: 'Complex', value: 'hard' },
];

const tabOptions = [
  { label: 'AI generate', value: 'generate' },
  { label: 'Paste or upload', value: 'upload' },
];

const modeOptions = [
  { label: 'Code Practice', value: 'code' },
  { label: 'General Typing', value: 'general' },
];

const customLanguage: Language = { id: 'custom', name: 'Custom', prismAlias: 'clike' };
const generalLanguage: Language = { id: 'general', name: 'General Text', prismAlias: 'text' };
const generateLanguages = SUPPORTED_LANGUAGES;
const uploadLanguages = [...SUPPORTED_LANGUAGES, customLanguage];

export const PracticeSetupModal: React.FC<PracticeSetupModalProps> = ({ isOpen, onClose, onStart, variant }) => {
  const context = useContext(AppContext);
  if (!context) throw new Error("AppContext not found");

  const {
    selectedLanguage, setSelectedLanguage, isLoadingSnippet, setLastPracticeAction,
    setupTab, setSetupTab, snippetLength, setSnippetLength, snippetLevel, setSnippetLevel,
    practiceMode, setPracticeMode, startMultiFileSession, showAlert, navigateTo,
    // Fix: Correctly destructure generalContentTypes from context
    generalContentTypes, setGeneralContentTypes
  } = context;

  const [selectedLength, setSelectedLength] = useState<SnippetLength>(snippetLength);
  const [selectedLevel, setSelectedLevel] = useState<SnippetLevel>(snippetLevel);
  const [selectedMode, setSelectedMode] = useState<PracticeMode>(practiceMode);
  const [pastedCode, setPastedCode] = useState('');

  // Fix: Initialize state with the value from Context (Memory)
  const [selectedContentTypes, setSelectedContentTypes] = useState<ContentType[]>(generalContentTypes);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pasteTextAreaRef = useRef<HTMLTextAreaElement>(null);
  const skipNextUploadAutoFocusRef = useRef(false);

  // Refs for focus management
  const tabsRef = useRef<HTMLDivElement>(null);
  const modeRef = useRef<HTMLDivElement>(null);
  const lengthRef = useRef<HTMLDivElement>(null);
  const levelRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const languageRef = useRef<any>(null);
  const generateBtnRef = useRef<HTMLButtonElement>(null);
  const selectFileRef = useRef<HTMLButtonElement>(null);
  const useCodeRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const actionButtonsRef = useRef<HTMLDivElement>(null);

  // Fix: Sync local state with global state when modal opens
  useEffect(() => {
    if (isOpen) {
      setSelectedLength(snippetLength);
      setSelectedLevel(snippetLevel);
      setSelectedMode(practiceMode);
      setSelectedContentTypes(generalContentTypes);
      setTimeout(() => generateBtnRef.current?.focus(), 50);
    }
  }, [isOpen, snippetLength, snippetLevel, practiceMode, generalContentTypes]);

  // Auto-focus on paste textarea when tab opens/changes via click (not arrow nav)
  useEffect(() => {
    if (isOpen && setupTab === 'upload') {
      if (skipNextUploadAutoFocusRef.current) {
        skipNextUploadAutoFocusRef.current = false;
        return;
      }
      const t = window.setTimeout(() => pasteTextAreaRef.current?.focus(), 50);
      return () => clearTimeout(t);
    }
  }, [isOpen, setupTab]);

  // Modal-specific shortcut keys (only active when modal is open)
  useAccessKey('A', () => setSetupTab('generate'), { disabled: !isOpen });
  useAccessKey('U', () => setSetupTab('upload'), { disabled: !isOpen });
  useAccessKey('C', () => setSelectedMode('code'), { disabled: !isOpen });
  useAccessKey('G', () => setSelectedMode('general'), { disabled: !isOpen });

  const handleStartGenerate = () => {
    // MANDATORY RESET: Clear any previous session state before starting
    setLastPracticeAction('generate');
    setPracticeMode(selectedMode);
    setSnippetLength(selectedLength);
    setSnippetLevel(selectedLevel);

    // Fix: Save the user's selection to Context Memory
    setGeneralContentTypes(selectedContentTypes);

    // Pass specific settings to onStart
    onStart(selectedLength, selectedLevel, null, selectedMode, selectedContentTypes);
  };

  const handleCustomCodeSubmit = (code: string) => {
    if (code.trim().length < 2) {
      showAlert("Code must be at least 2 characters long.", 'error');
      return;
    }
    setLastPracticeAction('upload');

    if (selectedMode === 'general') {
      setSelectedLanguage(generalLanguage);
    }

    // For custom code, content types don't matter, pass undefined or empty array
    onStart(null, null, code, selectedMode);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files) as File[];
      if (files.length === 1) {
        const file = files[0];
        const reader = new FileReader();
        reader.onload = (event) => {
          const text = event.target?.result as string;
          handleCustomCodeSubmit(text);
        };
        reader.readAsText(file);
      } else {
        const readFileContent = (file: File): Promise<{ file: File, isValid: boolean }> => {
          return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (event) => {
              const text = event.target?.result as string;
              resolve({ file, isValid: text.trim().length >= 2 });
            };
            reader.readAsText(file);
          });
        };

        try {
          const results = await Promise.all(files.map(readFileContent));
          const validFiles = results.filter(r => r.isValid).map(r => r.file);
          const invalidFiles = results.filter(r => !r.isValid).map(r => r.file);

          if (validFiles.length === 0) {
            showAlert("All selected files are invalid. Code must be at least 2 characters long.", 'error');
          } else {
            if (invalidFiles.length > 0) {
              const invalidNames = invalidFiles.map(f => f.name).join(', ');
              showAlert(`Skipped ${invalidFiles.length} invalid file(s) (<2 chars): ${invalidNames}`, 'warning', 6000);
            }

            if (selectedMode === 'general') {
              setSelectedLanguage(generalLanguage);
            }
            await startMultiFileSession(validFiles);

            onClose();
            navigateTo('practice');
          }
        } catch (error) {
          console.error("Multi-file session start failed:", error);
          showAlert("An unexpected error occurred while processing files.", 'error');
        }
      }
    }
  };

  const toggleContentType = (type: ContentType) => {
    setSelectedContentTypes(prev => {
      if (prev.includes(type)) {
        // Prevent deselecting the last item
        if (prev.length === 1) return prev;
        return prev.filter(t => t !== type);
      } else {
        return [...prev, type];
      }
    });
  };

  // Keyboard Navigation Logic
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.defaultPrevented) return;

      const target = e.target as HTMLElement;
      const isTextInput = target.tagName === 'TEXTAREA' || (target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'text');

      if ((e.ctrlKey || e.shiftKey || e.altKey) && e.key === 'Enter') {
        e.preventDefault();
        if (setupTab === 'generate') {
          if (!isLoadingSnippet) handleStartGenerate();
        } else {
          if (pastedCode.trim()) handleCustomCodeSubmit(pastedCode);
        }
        return;
      }

      // Stop Arrow navigation if in text input/textarea to allow normal cursor movement.
      // Users exit the textarea with Shift+Tab (up) or Tab (down).
      if (isTextInput && e.key.startsWith('Arrow')) return;

      const focusActiveChild = (container: HTMLElement | null, selector: string) => {
        if (!container) return;
        const targetEl =
          (container.querySelector(selector) as HTMLElement | null) ||
          (container.querySelector('button:not([disabled])') as HTMLElement | null);
        targetEl?.focus();
      };

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const current = document.activeElement;
        const direction = e.key === 'ArrowRight' ? 1 : -1;

        // Source tabs (AI generate / Paste or upload)
        if (tabsRef.current?.contains(current)) {
          e.preventDefault();
          const nextTab: 'generate' | 'upload' = setupTab === 'generate' ? 'upload' : 'generate';
          if (nextTab === 'upload') {
            skipNextUploadAutoFocusRef.current = true;
          }
          setSetupTab(nextTab);
          requestAnimationFrame(() => {
            const buttons = tabsRef.current?.querySelectorAll('button') as NodeListOf<HTMLButtonElement> | undefined;
            if (buttons) {
              const idx = nextTab === 'generate' ? 0 : 1;
              buttons[idx]?.focus();
            }
          });
          return;
        }

        // Mode choice (Code / General typing)
        if (modeRef.current?.contains(current)) {
          e.preventDefault();
          const nextMode: PracticeMode = selectedMode === 'code' ? 'general' : 'code';
          setSelectedMode(nextMode);
          requestAnimationFrame(() => {
            const buttons = modeRef.current?.querySelectorAll('button') as NodeListOf<HTMLButtonElement> | undefined;
            if (buttons) {
              const idx = nextMode === 'code' ? 0 : 1;
              buttons[idx]?.focus();
            }
          });
          return;
        }

        // Footer action buttons (Cancel / Start practice or Use this text)
        const primaryBtn = setupTab === 'generate' ? generateBtnRef.current : useCodeRef.current;
        if (current === primaryBtn || current === backRef.current) {
          e.preventDefault();
          if (current === primaryBtn) {
            backRef.current?.focus();
          } else if (primaryBtn && !primaryBtn.disabled) {
            primaryBtn.focus();
          }
          return;
        }

        // Include content type chips (General typing mode)
        if (contentRef.current?.contains(current)) {
          e.preventDefault();
          const buttons = Array.from(contentRef.current.querySelectorAll('button')) as HTMLButtonElement[];
          const idx = buttons.indexOf(current as HTMLButtonElement);
          if (idx !== -1) {
            const nextIdx = (idx + direction + buttons.length) % buttons.length;
            buttons[nextIdx]?.focus();
          }
          return;
        }
      }

      if (e.key === 'Enter' && contentRef.current?.contains(document.activeElement)) {
        e.preventDefault();
        (document.activeElement as HTMLElement).click();
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const order: {
          ref: React.RefObject<any>;
          type: 'segmented' | 'tablist' | 'mode' | 'select' | 'input' | 'button' | 'container';
        }[] = [];

        order.push({ ref: tabsRef, type: 'tablist' });
        order.push({ ref: modeRef, type: 'mode' });

        if (setupTab === 'generate') {
          if (selectedMode === 'code') {
            order.push({ ref: languageRef, type: 'select' });
          }
          order.push({ ref: lengthRef, type: 'segmented' });
          if (selectedMode === 'code') {
            order.push({ ref: levelRef, type: 'segmented' });
          } else {
            order.push({ ref: contentRef, type: 'container' });
          }
          order.push({ ref: actionButtonsRef, type: 'container' });
        } else {
          if (selectedMode === 'code') {
            order.push({ ref: languageRef, type: 'select' });
          }
          order.push({ ref: pasteTextAreaRef, type: 'input' });
          order.push({ ref: selectFileRef, type: 'button' });
          order.push({ ref: actionButtonsRef, type: 'container' });
        }

        const currentElement = document.activeElement;
        const currentIndex = order.findIndex(item => {
          if (item.type === 'select') {
            return item.ref.current?.getTriggerElement?.() === currentElement;
          }
          if (
            item.type === 'container' ||
            item.type === 'segmented' ||
            item.type === 'tablist' ||
            item.type === 'mode'
          ) {
            return item.ref.current?.contains(currentElement);
          }
          return item.ref.current === currentElement;
        });

        if (currentIndex !== -1) {
          e.preventDefault();
          const direction = e.key === 'ArrowDown' ? 1 : -1;
          const nextIndex = (currentIndex + direction + order.length) % order.length;
          const nextItem = order[nextIndex];

          if (nextItem.type === 'select') {
            nextItem.ref.current?.focus();
          } else if (nextItem.type === 'tablist') {
            focusActiveChild(nextItem.ref.current, 'button[aria-selected="true"]');
          } else if (nextItem.type === 'mode') {
            focusActiveChild(nextItem.ref.current, 'button[aria-pressed="true"]');
          } else if (nextItem.type === 'container') {
            if (nextItem.ref === actionButtonsRef) {
              const primaryBtn = setupTab === 'generate' ? generateBtnRef.current : useCodeRef.current;
              if (primaryBtn && !primaryBtn.disabled) {
                primaryBtn.focus();
              } else {
                backRef.current?.focus();
              }
            } else if (nextItem.ref === contentRef) {
              focusActiveChild(nextItem.ref.current, 'button');
            } else {
              const firstInput = nextItem.ref.current?.querySelector('input');
              firstInput?.focus();
            }
          } else {
            nextItem.ref.current?.focus();
          }
        }
        return;
      }

      if (e.altKey) {
        const key = e.key.toLowerCase();
        switch (key) {
          case 'a': setSetupTab('generate'); break;
          case 'u': setSetupTab('upload'); break;
          case 'c': setSelectedMode('code'); break;
          case 'g': setSelectedMode('general'); break;
          case 's': if (setupTab === 'generate') setSelectedLength('short'); break;
          case 'm': if (setupTab === 'generate') setSelectedLength('medium'); break;
          case 'l': if (setupTab === 'generate') setSelectedLength('long'); break;
          case 'b': if (setupTab === 'generate' && selectedMode === 'code') setSelectedLevel('easy'); break;
          case 't': if (setupTab === 'generate' && selectedMode === 'code') setSelectedLevel('medium'); break;
          case 'p': if (setupTab === 'generate' && selectedMode === 'code') setSelectedLevel('hard'); break;
          case 'h': if (setupTab === 'generate' && selectedMode === 'general') toggleContentType('characters'); break;
          case 'y': if (setupTab === 'generate' && selectedMode === 'general') toggleContentType('symbols'); break;
          case 'n': if (setupTab === 'generate' && selectedMode === 'general') toggleContentType('numbers'); break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoadingSnippet, selectedMode, setupTab, selectedLength, selectedLevel, selectedContentTypes, pastedCode, handleStartGenerate, handleCustomCodeSubmit]);

  const handleLanguageChange = (value: string) => {
    const langId = value;
    const lang = uploadLanguages.find(l => l.id === langId) || uploadLanguages[0];
    setSelectedLanguage(lang);
  };

  // Ensure a valid language is always selected (prevents "Select..." fallback bug)
  const validGenerateLangId = generateLanguages.some(l => l.id === selectedLanguage.id)
    ? selectedLanguage.id
    : generateLanguages[0].id;
  const validUploadLangId = uploadLanguages.some(l => l.id === selectedLanguage.id)
    ? selectedLanguage.id
    : uploadLanguages[0].id;

  const lengthHints: Record<SnippetLength, string> = {
    short: '~7 lines',
    medium: '~17 lines',
    long: '~27 lines',
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Start practice" maxWidthClass="max-w-md">
      <div className="space-y-3.5">
        {/* Source Tabs — Full-width icon tab bar fused cleanly to modal top divider */}
        <div
          ref={tabsRef}
          role="tablist"
          className="-mx-5 -mt-4 mb-1 grid grid-cols-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
        >
          {[
            { label: 'AI generate', value: 'generate' as const, icon: Wand2, key: 'A' },
            { label: 'Paste or upload', value: 'upload' as const, icon: Upload, key: 'U' },
          ].map((tab) => {
            const active = setupTab === tab.value;
            const Icon = tab.icon;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={(e) => {
                  setSetupTab(tab.value);
                  e.currentTarget.focus();
                }}
                className={`relative h-11 flex items-center justify-center gap-2 text-[13.5px] font-medium whitespace-nowrap btn-press cursor-pointer border-b-2 -mb-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)] ${
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--accent)] font-semibold'
                    : 'bg-transparent text-[var(--text-muted)] border-transparent hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[var(--accent)]' : ''}`} strokeWidth={1.85} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Simple Mode Choice */}
        <div className="grid grid-cols-2 gap-2.5" ref={modeRef}>
          {[
            {
              value: 'code' as PracticeMode,
              title: 'Code',
              desc: 'Syntax & indentation',
            },
            {
              value: 'general' as PracticeMode,
              title: 'General typing',
              desc: 'Words, numbers & symbols',
            },
          ].map((opt) => {
            const active = selectedMode === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedMode(opt.value)}
                className={`text-left px-3.5 py-2.5 rounded-control border btn-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-surface)] ${
                  active
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className={`text-[13.5px] font-semibold ${active ? 'text-[var(--text-primary)]' : ''}`}>
                  {opt.title}
                </div>
                <div className="text-[11.5px] text-[var(--text-muted)] mt-0.5 leading-snug">
                  {opt.desc}
                </div>
              </button>
            );
          })}
        </div>

        {setupTab === 'generate' && (
          <div className="space-y-4 relative z-20">
            {selectedMode === 'code' && (
              <div className="space-y-1.5">
                <label className="text-[12.5px] font-medium text-[var(--text-secondary)]">
                  Language
                </label>
                <Select
                  ref={languageRef}
                  options={generateLanguages.map(l => ({ label: l.name, value: l.id }))}
                  value={validGenerateLangId}
                  onChange={handleLanguageChange}
                  searchable
                />
              </div>
            )}

            {/* Separate full-width rows for Length and Complexity / Include */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <label className="text-[12.5px] font-medium text-[var(--text-secondary)]">Length</label>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {lengthHints[selectedLength]}
                  </span>
                </div>
                <SegmentedControl
                  ref={lengthRef}
                  options={lengthOptions}
                  selectedValue={selectedLength}
                  onSelect={(value) => {
                    setSelectedLength(value as SnippetLength);
                    lengthRef.current?.focus();
                  }}
                  accessKeyChars={['S', 'M', 'L']}
                />
              </div>

              {selectedMode === 'code' ? (
                <div className="space-y-1.5">
                  <label className="block text-[12.5px] font-medium text-[var(--text-secondary)]">Complexity</label>
                  <SegmentedControl
                    ref={levelRef}
                    options={levelOptions}
                    selectedValue={selectedLevel}
                    onSelect={(value) => {
                      setSelectedLevel(value as SnippetLevel);
                      levelRef.current?.focus();
                    }}
                    accessKeyChars={['B', 'T', 'P']}
                  />
                </div>
              ) : (
                <div className="space-y-1.5" ref={contentRef}>
                  <label className="block text-[12.5px] font-medium text-[var(--text-secondary)]">Include</label>
                  <div className="flex items-center gap-1 p-1 rounded-control bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
                    {(['characters', 'numbers', 'symbols'] as ContentType[]).map((ct) => {
                      const active = selectedContentTypes.includes(ct);
                      return (
                        <button
                          key={ct}
                          type="button"
                          onClick={() => toggleContentType(ct)}
                          aria-pressed={active}
                          className={`flex-1 h-8 px-2 text-[12.5px] font-medium rounded-[6px] capitalize btn-press ${
                            active
                              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-card font-semibold'
                              : 'bg-transparent text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {ct === 'characters' ? 'Letters' : ct}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {setupTab === 'upload' && (
          <div className="space-y-3">
            {selectedMode === 'code' && (
              <div className="space-y-1.5">
                <label className="text-[12.5px] font-medium text-[var(--text-secondary)]">Language</label>
                <Select
                  ref={languageRef}
                  options={uploadLanguages.map(l => ({ label: l.name, value: l.id }))}
                  value={validUploadLangId}
                  onChange={handleLanguageChange}
                  searchable
                />
              </div>
            )}
            <div className="space-y-1.5">
              <label className="text-[12.5px] font-medium text-[var(--text-secondary)]">Paste code</label>
              <textarea
                ref={pasteTextAreaRef}
                className="w-full h-24 p-2.5 rounded-control bg-[var(--bg-subtle)] border border-[var(--border-strong)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] font-mono text-[12.5px] focus:border-[var(--accent)] outline-none resize-none"
                placeholder="Paste your code here..."
                value={pastedCode}
                onChange={(e) => setPastedCode(e.target.value)}
              />
            </div>

            <div className="relative py-0.5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[var(--border-hairline)]"></div>
              </div>
              <div className="relative flex justify-center text-[11.5px]">
                <span className="px-2 bg-[var(--bg-surface)] text-[var(--text-muted)]">Or upload file</span>
              </div>
            </div>

            <div className="flex justify-center">
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept=".txt,.js,.jsx,.ts,.tsx,.py,.java,.cpp,.c,.h,.hpp,.cs,.go,.rs,.php,.rb,.html,.css,.json,.md"
                onChange={handleFileChange}
                multiple
              />
              <Button
                ref={selectFileRef}
                variant="secondary"
                onClick={() => fileInputRef.current?.click()}
                className="w-full"
              >
                <UploadIcon className="w-4 h-4 mr-2" />
                Select File(s)
              </Button>
            </div>
          </div>
        )}

        <div className="flex justify-center items-center gap-2.5 pt-3 border-t border-[var(--border-hairline)]" ref={actionButtonsRef}>
          <Button
            ref={backRef}
            variant="outline"
            onClick={onClose}
          >
            Cancel
          </Button>
          {setupTab === 'generate' ? (
            <Button
              ref={generateBtnRef}
              variant="primary"
              onClick={handleStartGenerate}
              isLoading={isLoadingSnippet}
              accessKeyChar="Enter"
              accessKeyLabel="↵"
            >
              Start practice
            </Button>
          ) : (
            <Button
              ref={useCodeRef}
              variant="primary"
              onClick={() => handleCustomCodeSubmit(pastedCode)}
              disabled={!pastedCode.trim()}
            >
              Use this text
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};