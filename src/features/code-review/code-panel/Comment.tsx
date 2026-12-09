// Copyright © 2026 Rutgers, the State University of New Jersey. All rights reserved except as defined by the Rutgers Non-Commercial License, included with this software.
/**********************************************************************************************************************/
/* Imports
/**********************************************************************************************************************/

/* react imports */
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';

/* antd imports */

// We ignore eslint since Popover never explicitly used. We just use the classNames

import {
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  DislikeOutlined,
  LikeOutlined,
  LinkOutlined,
  RobotOutlined,
  LoadingOutlined,
  PushpinOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Input, message, Popover, Space, Tag, Typography } from 'antd';

/* codePost imports */
import { hostname } from '../../../serviceWorker';

import CPButton from '../../../components/core/CPButton';
import CPFlex from '../../../components/core/CPFlex';
import CPPointInput from '../../../components/core/CPPointInput';
import CPTooltip from '../../../components/core/CPTooltip';

import { getOsTriggerKeyFromEvent } from '../../../components/core/operatingSystem';

import { tooltips } from '../../../components/core/tooltips';

import BlockMarkdown from '../../../components/core/BlockMarkdown';

import Badge from '../../../components/core/Badge';

import { UiComment, getCommentKind, getCommentLabel, type CommentType } from '../../../utils/comments';
import { type FileType } from '../../../utils/file';
import { fileTypeRegistry } from '../formats';
import type { RubricCategoryType, RubricCommentType } from '../../../types/models';

import { wait } from '../../../utils/animation';

import { ConsoleThemeContext, consoleThemes } from '../../../styles/abstracts/_console-theme-context';
import { DARK_GREEN_TAG, DARK_RED_TAG, GREEN_TAG, RED_TAG } from '../../../theme/tagStyles';

import { findBlockElement } from './BlockUtils.tsx';
import {
  scrollHighlightIntoView,
  scrollWithinContainer,
  useCommentHighlightStore,
  useHoveredCommentId,
} from './CommentHighlightContext';

import CommentToRubric from './CommentToRubric';

import { generateComment } from '../../../utils/aiService';
import { apiErrorMessageAsync } from '../../../lib/apiError';
import { usePermissionsStore, selectCaps } from '../../../stores/usePermissionsStore';

/**********************************************************************************************************************/

export type UICommentType = 'readonly' | 'active' | 'inactive';

export type CommentStatus = 'edited' | 'saved' | 'idle' | 'error';

type CommentCardCSSVariable = '--comment-header-bg' | '--comment-header-border' | '--comment-header-text';

type CommentCardStyle = React.CSSProperties & Record<CommentCardCSSVariable, string>;

const { TextArea } = Input;

/* Compare two rubricComments using a minimal number of comparisons
 * This function defines what rubricComment equality means from the perspective of a comment.
 * For example, we shouldn't need to save a comment just because its rubricComment.comments
 * field changed (e.g. because the rubric comment was applied by another comment somewhere else).
 */
const cheapEqRubricComments = (rc1: RubricCommentType | undefined, rc2: RubricCommentType | undefined) => {
  // Returns true if references match OR if both rc1 and rc2 are undefined
  if (rc1 === rc2) {
    return true;
  }

  // At this point, if this returns, only one of rc1 and rc2 are undefined
  if (rc1 === undefined || rc2 === undefined) {
    return false;
  }

  // Now, we know neither rc1 nor rc2 is undefined, so we can go ahead and compare meaningful properties
  if (rc1.text !== rc2.text) {
    return false;
  }

  if (rc1.pointDelta !== rc2.pointDelta) {
    return false;
  }

  if (rc1.category !== rc2.category) {
    return false;
  }

  return true;
};

const isEmpty = (text: null | string, pointDelta: number, rubricComment: RubricCommentType | undefined) => {
  return (!text || text.length === 0) && pointDelta === 0 && rubricComment === undefined;
};

interface ICommentProps {
  additiveGrading: boolean;
  commentType: UICommentType;
  comment: CommentType;
  file: FileType;
  rubricComment?: RubricCommentType;
  rubricCategories: RubricCategoryType[];

  isStudent: boolean;
  showExplanations: boolean;

  placement: number;

  changeActive: (id: number | undefined) => void;
  onSave: (comment: CommentType) => void;
  onDelete: (comment: CommentType) => void;
  removeRubricComment: (comment: CommentType, rubricComment: RubricCommentType) => void;
  onPin?: (data: {
    text: string;
    pointDelta: number | null;
    rubricComment: number | null;
    sourceComment: number;
    startLine?: number;
  }) => void;
  forceUpdate?: number;

  setCommentPlacements: () => void;

  updateFeedback: (feedback: number) => void;
  studentFeedbackOn: boolean;

  hideAuthor: boolean;
  forcedRubricMode: boolean;

  cursored: boolean;
  isSpotlit?: boolean;
  aiEnabled?: boolean; // Whether AI comment generation is available for this course
}

/**
 * Comment Component
 *
 * Displays and manages individual code comments with point values and text feedback.
 *
 * Key behaviors:
 * - Local state (text, points) is maintained for responsive editing without parent re-renders
 * - State syncs with props only when not actively editing (status !== 'edited')
 * - Saves occur on:
 *   1. Clicking the save button (checkmark)
 *   2. Pressing Shift+Enter
 *   3. Deactivating the comment (clicking away) if there are unsaved changes
 * - Empty comments are automatically deleted when deactivated
 *
 * Point representation:
 * - Internal storage: positive = penalty, negative = bonus
 * - Display: CPPointInput handles sign conversion via toggle (red/green)
 */
const Comment: React.FC<ICommentProps> = (props) => {
  const consoleTheme = useContext(ConsoleThemeContext);
  const { setHoveredCommentId } = useCommentHighlightStore();
  const hoveredCommentId = useHoveredCommentId();
  const isContextHovered = hoveredCommentId === props.comment.id;
  const prevPropsRef = useRef<ICommentProps>(undefined);

  // Read AI capability from the permissions store for this file's submission
  const submissionCapKey = props.file.submission ? `submission:${props.file.submission}` : undefined;
  const capGenerateAi = usePermissionsStore((s) => {
    if (submissionCapKey) {
      return selectCaps(s, submissionCapKey).generate_ai_comments;
    }
    return undefined;
  });
  const canGenerateAi = capGenerateAi ?? false;

  // Read provide_comment_feedback capability for this file's submission
  const capProvideFeedback = usePermissionsStore((s) => {
    if (submissionCapKey) {
      return selectCaps(s, submissionCapKey).provide_comment_feedback;
    }
    return undefined;
  });

  // Destructure callback functions to use in dependency arrays (prevents entire props object being a dependency)
  const { setCommentPlacements, changeActive, removeRubricComment, updateFeedback } = props;

  // Store setCommentPlacements in a ref to avoid it triggering useEffect re-runs
  const setCommentPlacementsRef = useRef(setCommentPlacements);
  useEffect(() => {
    setCommentPlacementsRef.current = setCommentPlacements;
  }, [setCommentPlacements]);

  /**********************************************************************************************************************/
  /* State Initialization
  /**********************************************************************************************************************/
  const initState = useCallback(() => {
    const text: string = props.comment.text ? props.comment.text : '';
    const points: number = UiComment.points(props.comment, props.rubricComment);
    const status: CommentStatus = text === '' && points === 0 && props.rubricComment === undefined ? 'edited' : 'idle';
    return { text, points, status };
  }, [props.comment, props.rubricComment]);

  const [status, setStatus] = useState<CommentStatus>(() => initState().status);
  const [text, setText] = useState<string>(() => initState().text);
  const [points, setPoints] = useState<number>(() => initState().points);
  const [showDeletePopover, setShowDeletePopover] = useState(false);
  const [hasHover, setHasHover] = useState(false);
  const [hasFocusWithin, setHasFocusWithin] = useState(false);
  const [makeRubric, setMakeRubric] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  /**********************************************************************************************************************/
  /* Helper Functions
  /**********************************************************************************************************************/

  const roundDownToNearestMultiple = (n: number, m: number) => {
    return Math.floor(n / m) * m;
  };

  const roundUpToNearestMultiple = (n: number, m: number) => {
    return Math.ceil(n / m) * m;
  };

  /**********************************************************************************************************************/
  /* Status Management
  /**********************************************************************************************************************/

  const edited = useCallback(() => {
    setStatus('edited');
  }, []);

  // Track the last forceUpdate value to detect changes
  const lastForceUpdateRef = useRef(props.forceUpdate);
  useEffect(() => {
    if (props.forceUpdate && props.forceUpdate !== lastForceUpdateRef.current) {
      setText(props.comment.text || '');
      edited();
      lastForceUpdateRef.current = props.forceUpdate;
    }
  }, [props.forceUpdate, props.comment.text, edited]);

  /**********************************************************************************************************************/
  /* AI Comment Generation
  /**********************************************************************************************************************/

  const handleGenerateComment = useCallback(async () => {
    if (isGenerating || !props.aiEnabled) return;

    setIsGenerating(true);
    try {
      const generatedText = await generateComment({
        file_id: props.file.id ?? 0,
        start_line: props.comment.startLine!,
        end_line: props.comment.endLine!,
        start_char: props.comment.startChar ?? undefined,
        end_char: props.comment.endChar ?? undefined,
        rubric_comment_id: props.rubricComment?.id,
        existing_text: text,
        points: points,
      });
      setText(generatedText);
      edited(); // Mark as edited so it can be saved
    } catch (error) {
      message.error((await apiErrorMessageAsync(error)) ?? 'Failed to generate comment');
    } finally {
      setIsGenerating(false);
    }
  }, [
    isGenerating,
    props.aiEnabled,
    props.file.id,
    props.comment.startLine,
    props.comment.endLine,
    props.comment.startChar,
    props.comment.endChar,
    props.rubricComment?.id,
    text,
    points,
    edited,
  ]);

  const idle = useCallback(() => {
    setStatus('idle');
  }, []);

  const fadeSavedState = useCallback(async () => {
    setStatus('saved');
    await wait(1000);
    setStatus('idle');
  }, []);

  // Debounce timer for scroll-to-highlight when hovering a comment card
  const highlightScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const highlightRelatedComment = useCallback(() => {
    // Instant: update context so CSS hover class is applied immediately
    setHoveredCommentId(props.comment.id);

    // Cancel any pending scroll from a previous hover
    if (highlightScrollTimerRef.current) {
      clearTimeout(highlightScrollTimerRef.current);
    }

    // Debounce the scroll + heavy DOM work so quick mouse sweeps across
    // the comment list don't cause jittery code scrolling
    highlightScrollTimerRef.current = setTimeout(() => {
      // Check if the highlight is already visible in the code scroll area
      const highlightEl = document.querySelector<HTMLElement>(`.highlight-${props.comment.id}`);
      const codeScrollArea = document.getElementById('code-scroll-area');
      const alreadyVisible =
        highlightEl &&
        codeScrollArea &&
        (() => {
          const hRect = highlightEl.getBoundingClientRect();
          const cRect = codeScrollArea.getBoundingClientRect();
          return hRect.top >= cRect.top + 10 && hRect.bottom <= cRect.bottom - 10;
        })();

      if (!alreadyVisible) {
        scrollHighlightIntoView(props.comment.id, { lineNumber: props.comment.startLine ?? undefined });
      }

      const mode = props.commentType === 'readonly' ? 'readonly' : 'active';
      const blockElement = fileTypeRegistry.focusBlock(props.file, props.comment.startLine ?? 0, mode);

      if (blockElement && !alreadyVisible) {
        // Only scroll for rich block types (markdown/jupyter/image).
        // PDF handles its own scroll via PdfHighlightLayer; line-based types don't have blocks.
        const ft = fileTypeRegistry.detect(props.file);
        if (ft.capabilities.comments === 'block') {
          scrollWithinContainer(blockElement, 'smooth', 'center');
        }
      }

      if (blockElement) {
        // Save original aria attributes for restoration in unhighlight
        if (blockElement.dataset.originalRole === undefined) {
          const existingRole = blockElement.getAttribute('role');
          blockElement.dataset.originalRole = existingRole ?? '';
        }

        if (blockElement.dataset.originalTabIndex === undefined) {
          const existingTabIndex = blockElement.getAttribute('tabindex');
          blockElement.dataset.originalTabIndex = existingTabIndex ?? '';
        }

        if (blockElement.dataset.originalAriaHidden === undefined) {
          const existingAriaHidden = blockElement.getAttribute('aria-hidden');
          blockElement.dataset.originalAriaHidden = existingAriaHidden ?? '';
        }

        // Tell aria screen readers that the comment is highlighted
        blockElement.setAttribute('aria-hidden', 'false');
        blockElement.setAttribute('role', 'alert');
        blockElement.setAttribute('tabindex', '0');
      }
    }, 150);
  }, [props.comment.id, props.comment.startLine, props.file, props.commentType, setHoveredCommentId]);

  const unhighlightRelatedComment = useCallback(() => {
    if (hoveredCommentId === props.comment.id) {
      setHoveredCommentId(null);
    }

    const mode = props.commentType === 'readonly' ? 'readonly' : 'active';
    fileTypeRegistry.blurBlock(props.file, props.comment.startLine ?? 0, mode);

    const blockElement = findBlockElement(props.file, props.comment.startLine) as HTMLElement | null;

    if (blockElement) {
      const { originalRole, originalTabIndex, originalAriaHidden } = blockElement.dataset;

      if (originalRole !== undefined) {
        if (originalRole === '') {
          blockElement.removeAttribute('role');
        } else {
          blockElement.setAttribute('role', originalRole);
        }
        delete blockElement.dataset.originalRole;
      } else {
        blockElement.removeAttribute('role');
      }

      if (originalTabIndex !== undefined) {
        if (originalTabIndex === '') {
          blockElement.removeAttribute('tabindex');
        } else {
          blockElement.setAttribute('tabindex', originalTabIndex);
        }
        delete blockElement.dataset.originalTabIndex;
      } else {
        blockElement.removeAttribute('tabindex');
      }

      if (originalAriaHidden !== undefined) {
        if (originalAriaHidden === '') {
          blockElement.removeAttribute('aria-hidden');
        } else {
          blockElement.setAttribute('aria-hidden', originalAriaHidden);
        }
        delete blockElement.dataset.originalAriaHidden;
      } else {
        blockElement.removeAttribute('aria-hidden');
      }
    }
  }, [hoveredCommentId, props.comment.id, props.comment.startLine, props.file, props.commentType, setHoveredCommentId]);

  const focusNextCommentBlock = useCallback(() => {
    if (props.commentType === 'readonly') {
      return;
    }

    const fileCodeType = fileTypeRegistry.detect(props.file);
    if (!fileCodeType.capabilities.blockFocus) {
      return;
    }

    const currentBlock = findBlockElement(props.file, props.comment.startLine!) as HTMLElement | null;
    const container = currentBlock?.closest('#code-markdown') ?? document.getElementById('code-markdown');
    if (!container) {
      return;
    }

    const focusableBlocks = Array.from(container.querySelectorAll<HTMLElement>('[index-number]')).filter((element) => {
      return element.tabIndex >= 0 || element.getAttribute('role') === 'button';
    });

    if (focusableBlocks.length === 0) {
      return;
    }

    const currentLine = props.comment.startLine!;
    const sortedBlocks = focusableBlocks
      .map((element) => {
        const attr = element.getAttribute('index-number');
        const line = attr ? parseInt(attr, 10) : Number.NaN;
        return { element, line } as { element: HTMLElement; line: number };
      })
      .filter((item) => Number.isFinite(item.line))
      .sort((a, b) => a.line - b.line);

    const nextBlock = sortedBlocks.find((item) => item.line > currentLine);
    if (!nextBlock) {
      return;
    }

    window.requestAnimationFrame(() => {
      nextBlock.element.focus();
    });
  }, [props.commentType, props.file, props.comment.startLine]);

  /**
   * Saves the comment with current local state (text and points).
   * Called when:
   * - User clicks the save button
   * - User presses Shift+Enter
   * - Comment is deactivated with unsaved changes
   */
  const save = useCallback(
    async (hexVal?: string, options?: { autoAdvance?: boolean }) => {
      const shouldAutoAdvance = options?.autoAdvance ?? true;

      // Mark the comment as handled to prevent downstream auto-save duplicate triggers
      idle();

      unhighlightRelatedComment();

      const comment = {
        ...props.comment,
        text: text,
        pointDelta: props.rubricComment ? null : points,
        rubricComment: props.rubricComment ? props.rubricComment.id : null,
        color: hexVal ? hexVal : props.comment.color,
      };

      try {
        await props.onSave(comment);
        if (shouldAutoAdvance) {
          focusNextCommentBlock();
        }
        fadeSavedState();
        setCommentPlacementsRef.current();
      } catch (error) {
        setStatus('error');
        message.error(
          (await apiErrorMessageAsync(error, 'text', 'pointDelta', 'rubricComment')) ?? 'Could not save the comment.',
        );
      }
    },
    [text, points, props, unhighlightRelatedComment, fadeSavedState, idle, focusNextCommentBlock],
  );

  const deleteComment = useCallback(
    async (e: React.MouseEvent | KeyboardEvent) => {
      try {
        e.preventDefault();
        e.stopPropagation();
        await props.onDelete(props.comment);
        setCommentPlacementsRef.current();
      } catch (error) {
        message.error((await apiErrorMessageAsync(error)) ?? 'Could not delete the comment.');
      }
    },
    [props],
  );

  /**********************************************************************************************************************/
  /* Comment Activation/Deactivation
  /**********************************************************************************************************************/

  const activate = useCallback(() => {
    changeActive(props.comment.id);
  }, [props.comment.id, changeActive]);

  const deactivate = useCallback(() => {
    changeActive(undefined);
  }, [changeActive]);

  /**********************************************************************************************************************/
  /* Rubric Comment Handlers
  /**********************************************************************************************************************/

  const removeRubricCommentHandler = useCallback(() => {
    if (props.rubricComment) {
      edited();

      if (props.forcedRubricMode) {
        setText('');
      }

      removeRubricComment(props.comment, props.rubricComment);
      setCommentPlacementsRef.current();
    }
  }, [props.rubricComment, props.forcedRubricMode, props.comment, edited, removeRubricComment]);

  /**********************************************************************************************************************/
  /* Point Input Handlers
  /**********************************************************************************************************************/

  const onChangePointInput = useCallback(
    (value: string | number) => {
      const parsed = parseFloat(value.toString());
      /**
       * CPPointInput handles sign conversion based on its toggle state (positive/negative).
       * The value received here already has the correct sign, so we use it directly.
       */
      const newPoints = isNaN(parsed) ? points : parsed;

      if (newPoints !== UiComment.points(props.comment, props.rubricComment)) {
        edited();
      } else {
        idle();
      }
      setPoints(newPoints);
    },
    [points, props.comment, props.rubricComment, edited, idle],
  );

  /**
   * Handles the plus button in the point input (decreases penalty or increases bonus).
   * Note: In the internal representation, more positive = more penalty.
   * So "plus" from the user's perspective means subtract 0.5 from internal value.
   */
  const onPlus = useCallback(() => {
    const newPoints = roundDownToNearestMultiple(points, 0.5) - 0.5;

    if (newPoints !== UiComment.points(props.comment, props.rubricComment)) {
      edited();
    } else {
      idle();
    }
    setPoints(newPoints);
  }, [points, props.comment, props.rubricComment, edited, idle]);

  /**
   * Handles the minus button in the point input (increases penalty or decreases bonus).
   * Note: In the internal representation, more positive = more penalty.
   * So "minus" from the user's perspective means add 0.5 to internal value.
   */
  const onMinus = useCallback(() => {
    const newPoints = roundUpToNearestMultiple(points, 0.5) + 0.5;

    if (newPoints !== UiComment.points(props.comment, props.rubricComment)) {
      edited();
    } else {
      idle();
    }
    setPoints(newPoints);
  }, [points, props.comment, props.rubricComment, edited, idle]);

  /**********************************************************************************************************************/
  /* Text Input Handlers
  /**********************************************************************************************************************/

  const onChangeText = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const newText = e.target.value;
      setText(newText);
      if (newText !== props.comment.text) {
        edited();
      } else {
        idle();
      }
    },
    [props.comment.text, edited, idle],
  );

  const handleShiftEnter = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        save();
        deactivate();
      }
    },
    [save, deactivate],
  );

  const onCommentClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.target instanceof HTMLElement && e.target.textContent === 'expand') {
        e.stopPropagation();
      } else {
        activate();
      }
    },
    [activate],
  );
  const onCommentEnter = useCallback(
    (e: React.KeyboardEvent) => {
      // Enter on the card opens it. A button inside the card, or in its delete dialog, handles its own Enter
      if (e.key === 'Enter' && e.target === e.currentTarget) {
        e.preventDefault();
        e.stopPropagation();
        activate();
      }
    },
    [activate],
  );

  const confirmDelete = useCallback(
    (e: React.MouseEvent | KeyboardEvent) => {
      deleteComment(e);
      setShowDeletePopover(false);
    },
    [deleteComment],
  );

  const confirmCancelDelete = useCallback(() => {
    setShowDeletePopover(false);
  }, []);

  const handleDeletePopoverVisibleChange = useCallback((visible: boolean) => {
    setShowDeletePopover(visible);
  }, []);

  const handleCursorHotkeys = useCallback(
    (e: KeyboardEvent) => {
      if (!props.cursored) {
        return;
      }

      if (e.key === 'Enter' && !e.shiftKey && !showDeletePopover) {
        e.preventDefault();
        e.stopPropagation();
        if (props.commentType === 'active') {
          changeActive(undefined);
        } else {
          changeActive(props.comment.id);
        }
      }

      const triggerKey = getOsTriggerKeyFromEvent(e);

      if (e.key === 'd' && triggerKey) {
        e.preventDefault();
        e.stopPropagation();

        if (!showDeletePopover) {
          setShowDeletePopover(true);
        } else {
          confirmDelete(e);
        }
      }
    },
    [props.cursored, props.commentType, props.comment.id, showDeletePopover, confirmDelete, changeActive],
  );

  const handleHotkeys = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showDeletePopover) {
          confirmCancelDelete();
        } else {
          changeActive(undefined);
        }
      }

      // Enter confirms the delete, except on the dialog's own buttons, where it presses the focused one
      const onDeleteDialogButton = e.target instanceof Element && !!e.target.closest('.cp-delete-comment-popover');
      if (showDeletePopover && e.key === 'Enter' && !onDeleteDialogButton) {
        e.preventDefault();
        e.stopPropagation();
        confirmDelete(e);
      }

      if (props.commentType !== 'active') {
        return;
      }

      const triggerKey = getOsTriggerKeyFromEvent(e);

      if (e.key === 'd' && triggerKey) {
        e.preventDefault();
        e.stopPropagation();

        if (!showDeletePopover) {
          setShowDeletePopover(true);
        } else {
          confirmDelete(e);
        }
      }

      if (e.key === 'u' && triggerKey) {
        e.preventDefault();
        e.stopPropagation();
        removeRubricCommentHandler();
      }

      if (e.key === '[' && props.rubricComment === undefined && triggerKey) {
        e.preventDefault();
        e.stopPropagation();
        onMinus();
      } else if (e.key === ']' && props.rubricComment === undefined && triggerKey) {
        e.preventDefault();
        e.stopPropagation();
        onPlus();
      } else if (['[', ']'].includes(e.key) && triggerKey) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    [
      showDeletePopover,
      props.commentType,
      props.rubricComment,
      confirmCancelDelete,
      confirmDelete,
      removeRubricCommentHandler,
      onMinus,
      onPlus,
      changeActive,
    ],
  );

  const onMouseEnter = useCallback(() => {
    setHasHover(true);
    highlightRelatedComment();
  }, [highlightRelatedComment]);

  const onMouseLeave = useCallback(() => {
    // Cancel any pending debounced scroll on the highlight side
    if (highlightScrollTimerRef.current) {
      clearTimeout(highlightScrollTimerRef.current);
      highlightScrollTimerRef.current = null;
    }
    setHasHover(false);
    unhighlightRelatedComment();
  }, [unhighlightRelatedComment]);

  // ComponentDidMount - setup event listeners
  useEffect(() => {
    const handleCursorHotkeysTyped = handleCursorHotkeys as unknown as EventListener;
    const handleHotkeysTyped = handleHotkeys as unknown as EventListener;

    document.addEventListener('keydown', handleCursorHotkeysTyped);
    document.addEventListener('keydown', handleHotkeysTyped);

    // Schedule placement calculation on next frame after mount
    // This allows the TextArea to render and determine its actual height
    setCommentPlacementsRef.current();

    return () => {
      document.removeEventListener('keydown', handleCursorHotkeysTyped);
      document.removeEventListener('keydown', handleHotkeysTyped);
    };
    // Empty deps means this only runs once on mount, not on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ComponentDidUpdate - Handle all prop changes
  useEffect(() => {
    const prevProps = prevPropsRef.current;
    if (!prevProps) {
      prevPropsRef.current = props;
      return;
    }

    // If a rubric comment is linked, unlinked, or updated, make sure to recalculate points
    if (!cheapEqRubricComments(prevProps.rubricComment, props.rubricComment)) {
      if (props.forcedRubricMode && props.rubricComment === undefined) {
        setPoints(0);
      } else if (prevProps.rubricComment !== undefined && props.rubricComment === undefined) {
        setPoints(prevProps.rubricComment.pointDelta);
      } else {
        const commentTextArea = document.getElementById('comment-text-area');
        if (commentTextArea !== null) {
          commentTextArea.focus();
        }

        setPoints(UiComment.points(props.comment, props.rubricComment));
      }

      if (props.rubricComment) {
        if (props.rubricComment.instructionText && props.rubricComment.templateTextOn) {
          setText(props.rubricComment.instructionText);
        }
      }

      setCommentPlacementsRef.current();
    }

    if (props.commentType !== prevProps.commentType) {
      setCommentPlacementsRef.current();
    }

    /**
     * Sync local state with incoming props when not actively editing.
     * This prevents overwriting the user's input while they're typing,
     * but allows updates from the server (after save) to be reflected.
     */
    if (status !== 'edited') {
      if (prevProps.comment.text !== props.comment.text) {
        setText(props.comment.text || '');
      }

      if (!props.rubricComment && prevProps.comment.pointDelta !== props.comment.pointDelta) {
        setPoints(props.comment.pointDelta || 0);
      }
    }

    // If a comment is finalized, then reset the state
    if (['active', 'inactive'].includes(prevProps.commentType) && props.commentType === 'readonly') {
      const newState = initState();
      setText(newState.text);
      setPoints(newState.points);
      setStatus(newState.status);
    }

    // If the comment is a new comment, and was previously active, and if the file is the same (not switching of files), activate this comment
    if (
      prevProps.comment.id !== props.comment.id &&
      prevProps.commentType === 'active' &&
      prevProps.file.id === props.file.id
    ) {
      activate();
    }

    /**
     * Handle comment deactivation (when user clicks away).
     * - If the comment is empty, delete it (likely created by mistake)
     * - If there are unsaved edits, save them automatically
     */
    if (
      prevProps.commentType === 'active' &&
      props.commentType === 'inactive' &&
      prevProps.comment.id === props.comment.id
    ) {
      if (isEmpty(text, points, props.rubricComment)) {
        props.onDelete(props.comment);
      } else if (status === 'edited') {
        save(undefined, { autoAdvance: false });
      }
    }

    prevPropsRef.current = props;
  }, [props, text, points, status, initState, activate, save]);

  // Render
  const className = `cp-comment cp-comment--${props.commentType} ant-popover ant-popover-placement-rightTop`;

  const commentElements: { [key: string]: React.ReactNode } = {
    line: null,
    points: null,
    status: null,
    comment: null,
    rubricComment: null,
    rubricCommentAction: null,
    saveButton: null,
    deleteButton: null,
    author: null,
    share: null,
  };

  let onClick: ((e: React.MouseEvent) => void) | undefined = undefined;
  let onKeyDown: ((e: React.KeyboardEvent) => void) | undefined = undefined;
  let cursor = 'auto';

  //////////////////////////////////////////////////////////////////////////////////////////
  // -------------------------- codeType ['code', 'markdown'] --------------------------- //
  //////////////////////////////////////////////////////////////////////////////////////////

  const commentKind = getCommentKind(props.comment, props.file);
  commentElements.line = (
    <span className="cp-label--mid-bold cp-label--italic" style={{ color: consoleTheme.consoleTheme.commentTitleText }}>
      {getCommentLabel(commentKind, props.comment.startLine, props.comment.endLine)}
    </span>
  );

  const badge = <Badge count={points * -1} />;

  //////////////////////////////////////////////////////////////////////////////////////////
  // ------------------------------------- author --------------------------------------- //
  //////////////////////////////////////////////////////////////////////////////////////////

  if (props.comment.author && (!props.isStudent || !props.hideAuthor)) {
    commentElements.author = (
      <span className="cp-label--italic cp-label--small" style={{ color: consoleTheme.consoleTheme.commentAuthor }}>
        Author: {props.comment.author}
      </span>
    );
  }

  //////////////////////////////////////////////////////////////////////////////////////////
  // ------------------------------------- share ---------------------------------------- //
  //////////////////////////////////////////////////////////////////////////////////////////

  const shareComment = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const host = hostname();
    const link = `${host}/code/${props.file.submission}/?comment=${props.comment.id}`;
    navigator.clipboard.writeText(link);
    message.info('Link copied to clipboard!');
  };

  commentElements.share = (
    <span className="comment-share">
      <CPTooltip title="Copy link to this comment">
        <CPButton
          cpType="secondary"
          onClick={shareComment}
          icon={<LinkOutlined />}
          aria-label="Copy link to this comment"
          style={{ cursor: 'pointer', border: '0px', backgroundColor: 'transparent', marginLeft: '-9px' }}
        />
      </CPTooltip>
    </span>
  );

  //////////////////////////////////////////////////////////////////////////////////////////
  // -------------------- commentStatus ['edited', 'saved', 'error'] -------------------- //
  //////////////////////////////////////////////////////////////////////////////////////////

  switch (status) {
    case 'edited':
      commentElements.status = (
        <Tag color="orange" style={{ color: consoleTheme.consoleTheme.commentTitleText, marginLeft: '-9px' }}>
          {!text ? '' : 'Edited...'}
        </Tag>
      );
      break;
    case 'saved':
      commentElements.status = (
        <Tag color="success" style={{ marginLeft: '-9px' }}>
          Saved!
        </Tag>
      );
      break;
    case 'error':
      commentElements.status = (
        <Tag color="error" style={{ marginLeft: '-9px' }}>
          Error!
        </Tag>
      );
      break;
    default:
      commentElements.status = null;
  }

  //////////////////////////////////////////////////////////////////////////////////////////
  // ------------------ commentType ['active', 'inactive', 'readonly'] ------------------ //
  //////////////////////////////////////////////////////////////////////////////////////////

  const deletePopoverTitle = 'Delete this comment?';

  const popoverContent = (
    // Clicks stop here too: React bubbles them through the popover's portal to the card, which would open the comment
    <div onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <p style={{ maxWidth: '220px' }}>Its text and points are removed from the submission. This can't be undone.</p>
      <CPFlex
        left={[]}
        right={[
          <CPButton key="no" cpType="secondary" size="small" small={true} onClick={confirmCancelDelete}>
            Keep
          </CPButton>,
          <Button key="yes" type="primary" danger size="small" onClick={confirmDelete}>
            Delete
          </Button>,
        ]}
        gutterSize={14}
      />
    </div>
  );

  if (props.commentType === 'active') {
    const tooltip = props.rubricComment ? tooltips.grade.comments.pointsDisabled : null;

    const shouldDisableTextArea = props.forcedRubricMode && props.rubricComment === undefined;

    const forcedRubricTooltip = shouldDisableTextArea
      ? 'You must link a Rubric Comment before writing any feedback.'
      : null;

    commentElements.points = (
      <CPTooltip title={tooltip} hideThisOnHideTips={true}>
        <div>
          <CPPointInput
            value={points}
            onChange={onChangePointInput}
            disabled={props.forcedRubricMode || props.rubricComment ? true : false}
            onKeyDown={handleShiftEnter}
            defaultToPositive={props.additiveGrading}
          />
        </div>
      </CPTooltip>
    );

    commentElements.comment = (
      <CPTooltip title={forcedRubricTooltip} hideThisOnHideTips={true}>
        <div>
          <TextArea
            id="comment-text-area"
            aria-label="Comment text"
            autoSize
            className="cp-comment__text-area"
            placeholder={
              props.rubricComment && !props.rubricComment.templateTextOn
                ? props.rubricComment.instructionText
                : shouldDisableTextArea
                  ? 'Link a rubric comment first'
                  : 'Write a comment'
            }
            value={text}
            onChange={onChangeText}
            onPressEnter={handleShiftEnter}
            style={{
              backgroundColor: consoleTheme.consoleTheme.commentTextArea,
              color: consoleTheme.consoleTheme.text,
            }}
            disabled={shouldDisableTextArea}
            autoFocus
            onFocus={(e) => {
              const temp_value = e.target.value;
              e.target.value = '';
              e.target.value = temp_value;
            }}
          />
          {/* On its own row: the comment column is too narrow to share a line with the text. */}
          {canGenerateAi && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
              <CPTooltip title="Generate AI comment" hideThisOnHideTips={true}>
                <Button
                  type="text"
                  size="small"
                  iconPlacement="end"
                  icon={isGenerating ? <LoadingOutlined spin /> : <RobotOutlined />}
                  onClick={handleGenerateComment}
                  disabled={isGenerating || shouldDisableTextArea}
                >
                  Generate
                </Button>
              </CPTooltip>
            </div>
          )}
        </div>
      </CPTooltip>
    );

    commentElements.saveButton = (
      <CPTooltip title="Save comment [shift enter]">
        <CPButton
          cpType="secondary"
          icon={<CheckOutlined />}
          aria-label="Save comment"
          onClick={() => {
            save();
            deactivate();
          }}
        />
      </CPTooltip>
    );
    commentElements.deleteButton = isEmpty(text, points, props.rubricComment) ? (
      <CPButton cpType="danger" icon={<DeleteOutlined />} aria-label="Delete comment" onClick={confirmDelete} />
    ) : (
      <Popover
        title={deletePopoverTitle}
        open={showDeletePopover}
        onOpenChange={handleDeletePopoverVisibleChange}
        trigger="click"
        placement="bottomRight"
        content={popoverContent}
        overlayClassName="cp-delete-comment-popover"
        overlayStyle={{ zIndex: 2000 }}
      >
        <span onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
          <CPButton cpType="danger" icon={<DeleteOutlined />} aria-label="Delete comment" />
        </span>
      </Popover>
    );

    if (props.rubricComment) {
      commentElements.rubricCommentAction = (
        <Button
          type="text"
          size="small"
          icon={<CloseOutlined />}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            removeRubricCommentHandler();
          }}
          aria-label="Remove rubric comment"
        />
      );
    }
  }

  if (props.commentType === 'inactive') {
    commentElements.points = badge;
    commentElements.comment = (
      <div
        className="cp-comment__comment"
        style={{
          color: consoleTheme.consoleTheme.text,
          overflowWrap: 'break-word',
          wordWrap: 'break-word',
          wordBreak: 'break-word',
          whiteSpace: 'pre-wrap',
          maxWidth: '100%',
        }}
      >
        <BlockMarkdown source={text} />
      </div>
    );
    // The delete button on an inactive comment shows while the pointer or keyboard focus is on the card
    commentElements.deleteButton = (
      <Popover
        title={deletePopoverTitle}
        open={showDeletePopover}
        onOpenChange={handleDeletePopoverVisibleChange}
        trigger="click"
        placement="bottomRight"
        content={popoverContent}
        overlayClassName="cp-delete-comment-popover"
        overlayStyle={{ zIndex: 2000 }}
      >
        <span
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          style={hasHover || hasFocusWithin || showDeletePopover ? undefined : { visibility: 'hidden' }}
        >
          <CPButton cpType="danger" icon={<DeleteOutlined />} aria-label="Delete comment" />
        </span>
      </Popover>
    );

    onClick = onCommentClick;
    onKeyDown = onCommentEnter;
    cursor = 'pointer';
  }

  if (props.commentType === 'readonly') {
    commentElements.points = badge;
    commentElements.comment = (
      <div
        className="cp-comment__comment"
        style={{
          color: consoleTheme.consoleTheme.text,
          overflowWrap: 'break-word',
          wordWrap: 'break-word',
          wordBreak: 'break-word',
          whiteSpace: 'pre-wrap',
          maxWidth: '100%',
        }}
      >
        <BlockMarkdown source={text} />
      </div>
    );
  }

  //////////////////////////////////////////////////////////////////////////////////////////
  // --------------------------------- rubricComment ------------------------------------ //
  //////////////////////////////////////////////////////////////////////////////////////////

  if (props.rubricComment) {
    let rubricCommentClassName = 'cp-comment__rubric-comment';

    const alertStyle: React.CSSProperties = {
      marginBottom: '12px',
    };

    if (props.rubricComment.pointDelta > 0) {
      rubricCommentClassName = rubricCommentClassName.concat(' ', 'cp-comment__rubric-comment--negative');
    } else if (props.rubricComment.pointDelta < 0) {
      rubricCommentClassName = rubricCommentClassName.concat(' ', 'cp-comment__rubric-comment--positive');
    } else {
      rubricCommentClassName = rubricCommentClassName.concat(' ', 'cp-comment__rubric-comment--neutral');
      alertStyle.border = `1px solid ${consoleTheme.consoleTheme.commentTitleBorder}`;
      alertStyle.backgroundColor = consoleTheme.consoleTheme.commentBody;
      alertStyle.color = consoleTheme.consoleTheme.commentRubricCommentNeutral;
    }

    // Note: we should always be able to find the rubricComment's category in
    // props.rubricCategories, but we're playing it safe here.
    let rubricCategoryTitle = '';
    const matchedCategory = props.rubricCategories.find((cat: RubricCategoryType) => {
      return cat.id === props.rubricComment!.category;
    });
    if (matchedCategory !== undefined) {
      rubricCategoryTitle = matchedCategory.name;
    }

    const isPenalty = props.rubricComment.pointDelta > 0;
    const isBonus = props.rubricComment.pointDelta < 0;
    const alertType: 'error' | 'success' | 'info' = isPenalty ? 'error' : isBonus ? 'success' : 'info';
    const pointsAbs = Math.abs(props.rubricComment.pointDelta);
    const pointUnit = pointsAbs === 1 ? 'pt' : 'pts';
    const pointLabel = isPenalty
      ? `-${pointsAbs} ${pointUnit}`
      : isBonus
        ? `+${pointsAbs} ${pointUnit}`
        : `0 ${pointUnit}`;

    // antd's volcano and green presets fall short of AA on the light theme and are bright chips on the dark one
    const isLightTheme = consoleTheme.consoleTheme === consoleThemes.light;
    const pointTagStyle = isPenalty
      ? isLightTheme
        ? RED_TAG
        : DARK_RED_TAG
      : isBonus
        ? isLightTheme
          ? GREEN_TAG
          : DARK_GREEN_TAG
        : undefined;
    const removeAction = commentElements.rubricCommentAction;

    commentElements.rubricComment = (
      <Alert
        className={`${rubricCommentClassName} cp-comment__rubric-alert`}
        style={alertStyle}
        type={alertType}
        message={
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: removeAction ? 'space-between' : 'flex-start',
              gap: '12px',
            }}
          >
            <Space size={8} wrap style={{ minWidth: 0 }}>
              <Typography.Text strong style={{ wordBreak: 'break-word', whiteSpace: 'normal' }}>
                {rubricCategoryTitle || 'Rubric Comment'}
                {props.rubricComment.text && ` | ${props.rubricComment.text}`}
              </Typography.Text>
              <Tag color={pointTagStyle ? undefined : 'default'} style={pointTagStyle}>
                {pointLabel}
              </Tag>
            </Space>
            {removeAction}
          </div>
        }
        description={
          props.isStudent && props.rubricComment.explanation && props.rubricComment.explanation.length > 0 ? (
            <div
              className="cp-comment__rubric-description"
              style={{ color: consoleTheme.consoleTheme.text, fontStyle: 'italic' }}
            >
              <BlockMarkdown source={props.rubricComment.explanation} />
            </div>
          ) : undefined
        }
      />
    );
  }

  //////////////////////////////////////////////////////////////////////////////////////////
  // --------------------------------- feedback      ------------------------------------ //
  //////////////////////////////////////////////////////////////////////////////////////////

  let feedback = null;

  if (props.isStudent && props.rubricComment && props.studentFeedbackOn && capProvideFeedback !== false) {
    const feedbackScore = props.comment.feedback;

    const handleThumbsDown = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      updateFeedback(feedbackScore === -1 ? 0 : -1);
    };

    const handleThumbsUp = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      updateFeedback(feedbackScore === 1 ? 0 : 1);
    };

    feedback = (
      <div
        style={{
          display: 'flex',
          width: '100%',
          marginTop: '0px',
        }}
      >
        <CPTooltip title={feedbackScore === -1 ? 'Click to undo.' : 'I found this comment unhelpful.'}>
          <CPButton
            onClick={handleThumbsDown}
            aria-label="This comment was unhelpful"
            aria-pressed={feedbackScore === -1}
            style={{
              width: '50%',
              padding: '8px',
              cursor: 'pointer',
              backgroundColor: feedbackScore === -1 ? '#cf1322' : '#f0f0f0',
              color: feedbackScore === -1 ? 'white' : 'black',
              border: '1px solid #d9d9d9',
              borderRadius: '2px 0 0 0',
            }}
          >
            <DislikeOutlined />
          </CPButton>
        </CPTooltip>
        <CPTooltip title={feedbackScore === 1 ? 'Click to undo.' : 'I found this comment helpful.'}>
          <CPButton
            onClick={handleThumbsUp}
            aria-label="This comment was helpful"
            aria-pressed={feedbackScore === 1}
            style={{
              width: '50%',
              padding: '8px',
              cursor: 'pointer',
              backgroundColor: feedbackScore === 1 ? '#198665' : '#f0f0f0',
              color: feedbackScore === 1 ? 'white' : 'black',
              border: '1px solid #d9d9d9',
              borderLeft: 'none',
              borderRadius: '0 2px 0 0',
            }}
          >
            <LikeOutlined />
          </CPButton>
        </CPTooltip>
      </div>
    );
  }

  //////////////////////////////////////////////////////////////////////////////////////////
  // ---------------------------------- Components -------------------------------------- //
  //////////////////////////////////////////////////////////////////////////////////////////

  let titleLeft = [commentElements.line, commentElements.share, commentElements.status];
  // FIXME: Implement comment deep-linking and scrolling for block rendered files
  if (!fileTypeRegistry.detect(props.file).capabilities.deepLinking) {
    titleLeft = [commentElements.line, commentElements.status];
  }

  const onPinClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      if (props.onPin && text) {
        props.onPin({
          text: text,
          pointDelta: points,
          rubricComment: props.comment.rubricComment || null,
          sourceComment: props.comment.id,
          startLine: props.comment.startLine,
        });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [props.onPin, text, points, props.comment.rubricComment, props.comment.id, props.comment.startLine],
  );

  const titleRight = [commentElements.points];

  const footerLeft = [commentElements.author];

  const pinButton =
    props.onPin && props.commentType !== 'readonly' ? (
      <CPTooltip title="Pin comment">
        <Button
          className="cp-comment__action-btn"
          type="text"
          icon={<PushpinOutlined />}
          size="small"
          aria-label="Pin comment"
          onClick={onPinClick}
          disabled={!text}
        />
      </CPTooltip>
    ) : null;

  const footerRight = [pinButton, commentElements.saveButton, commentElements.deleteButton];

  // Sets zIndex explicitly to avoid style conflict when modals open on this page
  // Per: https://github.com/ant-design/ant-design/issues/6722
  const backgroundColor =
    props.cursored || props.isSpotlit
      ? 'lightblue'
      : props.comment.tags !== undefined && props.comment.tags.includes('late')
        ? '#fffbe6'
        : props.comment.color !== undefined && props.comment.color !== null
          ? props.comment.color
          : consoleTheme.consoleTheme.commentBody;

  const cardTitle = <CPFlex left={titleLeft} right={titleRight} gutterSize={14} />;

  const cardExtra =
    props.commentType === 'readonly' && props.hideAuthor ? null : (
      <CPFlex left={footerLeft} right={footerRight} gutterSize={10} style={{ minHeight: '32px' }} />
    );

  const cardStyle: CommentCardStyle = {
    backgroundColor,
    boxShadow: isContextHovered
      ? consoleTheme.consoleTheme.commentShadowFocused
      : consoleTheme.consoleTheme.commentShadow,
    '--comment-header-bg': consoleTheme.consoleTheme.commentTitle,
    '--comment-header-border': consoleTheme.consoleTheme.commentTitleBorder,
    '--comment-header-text': consoleTheme.consoleTheme.commentTitleText,
  };
  return (
    <>
      <div
        className={className}
        id={`comment-${props.comment.id}`}
        style={{
          cursor,
          position: 'relative',
          marginBottom: feedback ? '0px' : '10px',
        }}
        tabIndex={0}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onFocus={() => setHasFocusWithin(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) {
            setHasFocusWithin(false);
          }
        }}
        data-status={status}
      >
        <Card
          hoverable={true}
          title={cardTitle}
          variant="outlined"
          style={cardStyle}
          styles={{
            body: {
              padding: '12px 16px',
              backgroundColor,
            },
            header: {
              padding: '8px 16px',
              minHeight: '40px',
              backgroundColor: consoleTheme.consoleTheme.commentTitle,
              borderBottom: `1px solid ${consoleTheme.consoleTheme.commentTitleBorder}`,
            },
            title: { fontSize: '14px', fontWeight: 500, color: consoleTheme.consoleTheme.commentTitleText },
            extra: { marginTop: '4px' },
          }}
        >
          <div className="ant-popover-arrow" style={{ borderColor: backgroundColor }} />
          {commentElements.rubricComment}
          {commentElements.comment}
          {cardExtra && (
            <div
              style={{
                marginTop: '12px',
                paddingTop: '12px',
                borderTop: `1px solid ${consoleTheme.consoleTheme.commentTitleBorder}`,
              }}
            >
              {cardExtra}
            </div>
          )}
          {feedback && <div style={{ marginBottom: '10px' }}>{feedback}</div>}
        </Card>

        <CommentToRubric
          initialText={text}
          initialPointDelta={points}
          open={makeRubric}
          rubricCategories={props.rubricCategories}
          onCancel={() => setMakeRubric(false)}
        />
      </div>
    </>
  );
};

export default Comment;
