// Copyright © 2026 Rutgers, the State University of New Jersey. All rights reserved except as defined by the Rutgers Non-Commercial License, included with this software.
/**********************************************************************************************************************/
/* Imports
/**********************************************************************************************************************/

/* react imports */
import React, { useState } from 'react';

import {
  AuditOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  CloseOutlined,
  HistoryOutlined,
  MailOutlined,
  MessageOutlined,
  UserOutlined,
} from '@ant-design/icons';

/* antd imports */
import {
  Alert,
  Avatar,
  Button,
  Card,
  Col,
  Divider,
  Input,
  message,
  Modal,
  Row,
  Select,
  Space,
  Switch,
  Tabs,
  Tag,
  Typography,
  Badge as AntBadge,
} from 'antd';

import { apiErrorMessageAsync } from '../../../lib/apiError';

/* other library imports */
import dayjs from 'dayjs';
import localizedFormat from 'dayjs/plugin/localizedFormat';

dayjs.extend(localizedFormat);
import ReactMarkdown from 'react-markdown';

/* codePost imports */
import type { AssignmentType, AnonymousSubmissionType, StudentSubmissionType } from '../../../types/models';

import { ConsoleThemeContext, consoleThemes } from '../../../styles/abstracts/_console-theme-context';
import { RED_TAG } from '../../../theme/tagStyles';

import { osControlKey } from '../../../components/core/operatingSystem';
import CPButton from '../../../components/core/CPButton';
import CPTooltip from '../../../components/core/CPTooltip';
import { tooltips } from '../../../components/core/tooltips';

import { CodePostDate } from '../../../components/utils/CodepostDate';
import {
  useCourseCapabilities,
  usePermissionsStore,
  selectCaps,
  EMPTY_CAPS,
} from '../../../stores/usePermissionsStore';
import { useShallow } from 'zustand/react/shallow';
import { useCodeConsoleStore } from '../../../stores/useCodeConsoleStore';
import { useConsoleActions } from '../ConsoleActionsContext';

const { confirm } = Modal;
const { Text } = Typography;

/**********************************************************************************************************************/

type SubmissionInfoMode = 'write' | 'readOnly' | 'filesOnly';

const noopUpdateGrader = (submission: AnonymousSubmissionType) => Promise.resolve(submission);
const noopAddLateDayCredit = () => {};

const SubmissionInfo = ({ mode }: { mode: SubmissionInfoMode }) => {
  // Read from store
  const assignment = useCodeConsoleStore((s) => s.assignment)!;
  const storeSubmission = useCodeConsoleStore((s) => s.submission);
  const storeReadOnlySubmission = useCodeConsoleStore((s) => s.readOnlySubmission);
  const graders = useCodeConsoleStore((s) => s.graders);
  const course = useCodeConsoleStore((s) => s.course);
  const storeIsStudent = useCodeConsoleStore((s) => s.isStudent);

  // Read from actions context
  const { submission: submissionActions, session } = useConsoleActions();

  // Mode-dependent values
  const isWriteMode = mode === 'write';
  const isFilesOnly = mode === 'filesOnly';
  const submission = isWriteMode ? storeSubmission : undefined;
  const readOnlySubmission = !isWriteMode ? storeReadOnlySubmission : undefined;
  const isStudentMode = isFilesOnly ? true : storeIsStudent;
  const courseLateDayCreditsAllowable = isWriteMode ? (course?.lateDayCreditsAllowable ?? null) : null;
  const courseStudentsCanSeeGraders = course?.studentsCanSeeGraders;
  const updateGrader = isWriteMode ? submissionActions.updateGrader : noopUpdateGrader;
  const addLateDayCreditComment = isWriteMode ? submissionActions.addLateDayCreditComment : noopAddLateDayCredit;
  const graderEmail = isWriteMode ? session.userEmail : undefined;
  const onUpdateRegrade = isWriteMode ? submissionActions.updateRegrade : undefined;
  const submitStudentQuestion = !isFilesOnly ? submissionActions.submitStudentQuestion : undefined;
  const deleteStudentQuestion = !isFilesOnly ? submissionActions.deleteStudentQuestion : undefined;
  const { consoleTheme } = React.useContext(ConsoleThemeContext);
  const courseCaps = useCourseCapabilities(assignment.course);
  const capIsCourseAdmin = !!courseCaps.edit_course_settings;
  const capManageRegrades = !!courseCaps.manage_regrades;

  const subId = readOnlySubmission?.id ?? submission?.id;
  const subCaps = usePermissionsStore(useShallow((s) => (subId ? selectCaps(s, `submission:${subId}`) : EMPTY_CAPS)));
  const capRequestRegrade = subCaps.request_regrade === true;
  const capViewStudentIdentity = subCaps.view_student_identity;

  const [lateDaySelectValue, setLateDaySelectValue] = React.useState(
    submission !== undefined ? submission.lateDayCreditsUsed : 0,
  );

  let submittedInfo;
  let useLateDayCredits;

  if (submission !== undefined) {
    if (submission) {
      if (assignment.allowStudentUpload && assignment.uploadDueDate) {
        const two_hours = 3.6e6 * 2; // ms grace period
        const isLate =
          submission.dateUploaded !== null &&
          Date.parse(submission.dateUploaded!) > Date.parse(assignment.uploadDueDate) + two_hours;

        const due = dayjs(assignment.uploadDueDate);
        const daysLate = submission.dateUploaded ? dayjs(submission.dateUploaded).diff(due, 'days') + 1 : 0;

        if (courseLateDayCreditsAllowable !== null && isLate) {
          const onChange = async (val: number) => {
            const success = await addLateDayCreditComment(val);
            if (success) {
              setLateDaySelectValue(val);
            }
          };

          const arr = [...Array(courseLateDayCreditsAllowable).keys(), courseLateDayCreditsAllowable];
          const content = (
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <span>Use</span>
              <span style={{ margin: '0px 8px' }}>
                <Select
                  onChange={onChange}
                  value={lateDaySelectValue}
                  size="small"
                  style={{ width: 60 }}
                  disabled={submission.isFinalized}
                  options={arr.map((index: number) => ({ label: index.toString(), value: index.toString() }))}
                ></Select>
              </span>
              <span>Late Days</span>
            </div>
          );

          useLateDayCredits = (
            <div className="submission-info__late-day-credits" style={{ marginTop: 12 }}>
              <Alert title={content} type="warning" showIcon />
            </div>
          );
        }

        submittedInfo = (
          <div
            style={{
              backgroundColor: consoleTheme.siderSubmenuTitleBg, // Uses new polished darkbg
              borderRadius: 8,
              padding: '16px 12px',
              border: `1px solid ${consoleTheme.siderSubmenuBorder ? consoleTheme.siderSubmenuBorder.split('solid ')[1] : '#30363d'}`, // Extract color or use fallback
            }}
          >
            <Row gutter={[16, 12]}>
              <Col span={24}>
                <Space align="start">
                  <CalendarOutlined style={{ color: consoleTheme.siderMenuItemColor, fontSize: 16, marginTop: 2 }} />
                  <div>
                    <Text
                      style={{
                        fontSize: 12,
                        display: 'block',
                        color: consoleTheme.siderMenuItemColor,
                        fontWeight: 600,
                        letterSpacing: '0.02em',
                        textTransform: 'uppercase',
                      }}
                    >
                      Uploaded
                    </Text>
                    <Text style={{ color: consoleTheme.text }}>
                      {submission.dateUploaded ? <CodePostDate datetime={submission.dateUploaded} /> : 'Not uploaded'}
                    </Text>
                  </div>
                </Space>
              </Col>
              <Col span={24}>
                <Space align="start">
                  <ClockCircleOutlined style={{ color: consoleTheme.siderMenuItemColor, fontSize: 16, marginTop: 2 }} />
                  <div>
                    <Text
                      style={{
                        fontSize: 12,
                        display: 'block',
                        color: consoleTheme.siderMenuItemColor,
                        fontWeight: 600,
                        letterSpacing: '0.02em',
                        textTransform: 'uppercase',
                      }}
                    >
                      Due Date
                    </Text>
                    <Space>
                      <Text style={{ color: consoleTheme.text }}>
                        <CodePostDate datetime={assignment.uploadDueDate} />
                      </Text>
                      {isLate && (
                        <Tag
                          color={consoleTheme === consoleThemes.light ? undefined : 'volcano'}
                          style={{
                            // antd's volcano preset falls short of AA on the light theme
                            ...(consoleTheme === consoleThemes.light ? RED_TAG : undefined),
                            margin: 0,
                            fontSize: 12,
                            lineHeight: '18px',
                          }}
                        >
                          LATE {daysLate}d
                        </Tag>
                      )}
                    </Space>
                  </div>
                </Space>
              </Col>
            </Row>
            {useLateDayCredits}
          </div>
        );
      }
    }
  }

  let studentList;
  if (submission !== undefined) {
    const isAnonymous = capViewStudentIdentity === false || !!assignment.anonymousGrading;
    studentList = <Students submission={submission} isAnonymous={isAnonymous} />;
  } else {
    studentList = <Students submission={readOnlySubmission!} isAnonymous={false} />;
  }

  const canSeeGrader =
    assignment.studentsCanSeeGraders === true ||
    (assignment.studentsCanSeeGraders === null && courseStudentsCanSeeGraders === true);

  const hasGraderField = (sub: unknown): sub is { grader?: string | null } => {
    return !!sub && typeof sub === 'object' && 'grader' in sub;
  };

  const hasHasGraderField = (sub: unknown): sub is { hasGrader?: boolean } => {
    return sub !== null && typeof sub === 'object' && 'hasGrader' in sub;
  };

  const readOnlyGrader =
    readOnlySubmission && hasGraderField(readOnlySubmission) ? readOnlySubmission.grader : undefined;
  const readOnlyHasGrader =
    readOnlySubmission && hasHasGraderField(readOnlySubmission) ? !!readOnlySubmission.hasGrader : false;

  const submissionGraderEmail = submission?.grader ?? readOnlyGrader;
  const graderLabel =
    typeof submissionGraderEmail === 'string' && submissionGraderEmail.length > 0
      ? submissionGraderEmail
      : readOnlyHasGrader
        ? 'Assigned'
        : 'Unassigned';
  const showGraderToStudent = isStudentMode && (submissionGraderEmail || readOnlyHasGrader) && canSeeGrader;

  return (
    <div id="submission-info" style={{ padding: '10px 15px 15px' }}>
      <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
        {submittedInfo}

        <div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              textTransform: 'uppercase',
              color: consoleTheme.siderMenuItemColor,
              marginBottom: 8,
            }}
          >
            Students
          </div>
          {studentList}
        </div>

        {submission !== undefined && (
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                textTransform: 'uppercase',
                color: consoleTheme.siderMenuItemColor,
                marginBottom: 8,
                marginTop: 8,
              }}
            >
              Grader
            </div>
            <GraderInfo
              submission={submission}
              isCourseAdmin={capIsCourseAdmin}
              graders={graders}
              updateGrader={updateGrader}
            />
          </div>
        )}

        {showGraderToStudent && (
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                textTransform: 'uppercase',
                color: consoleTheme.siderMenuItemColor,
                marginBottom: 8,
                marginTop: 8,
              }}
            >
              Grader
            </div>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <Avatar
                size="small"
                icon={<AuditOutlined />}
                shape="square"
                style={{ backgroundColor: consoleTheme.avatarBackground }}
              />
              <span style={{ width: '8px' }} />
              <Text
                style={{
                  flex: 1,
                  minWidth: 0,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  color: consoleTheme.siderMenuItemColor,
                }}
              >
                {graderLabel}
              </Text>
            </div>
          </div>
        )}

        {submission !== undefined && submission.questionText ? (
          <GraderRegrade
            submission={submission}
            graderEmail={graderEmail}
            isCourseAdmin={capManageRegrades}
            onUpdateRegrade={onUpdateRegrade}
          />
        ) : null}

        {readOnlySubmission !== undefined &&
        submitStudentQuestion &&
        assignment.allowRegradeRequests &&
        capRequestRegrade ? (
          <StudentRegrade
            submission={readOnlySubmission}
            assignment={assignment}
            submitStudentQuestion={submitStudentQuestion}
            deleteStudentQuestion={deleteStudentQuestion}
          />
        ) : null}
      </Space>
    </div>
  );
};

/**********************************************************************************************************************/

interface IGraderInfoProps {
  submission: AnonymousSubmissionType;
  graders: string[];
  isCourseAdmin: boolean;
  updateGrader: (
    submission: AnonymousSubmissionType,
    graderUsername: string | undefined,
  ) => Promise<AnonymousSubmissionType>;
}

export const GraderInfo = (props: IGraderInfoProps) => {
  const [modalVisible, setModalVisible] = React.useState(false);

  const { consoleTheme } = React.useContext(ConsoleThemeContext);

  const handleChange = (grader: string) => {
    toggleModal();
    props
      .updateGrader(props.submission, grader)
      .then(() => {
        message.success(`Successfully assigned to ${grader}`);
      })
      .catch(async (e) => {
        message.error((await apiErrorMessageAsync(e, 'grader')) ?? 'Could not assign the grader.');
      });
  };

  const unassign = () => {
    props
      .updateGrader(props.submission, '')
      .then(() => {
        message.success('Successfully unassigned submission');
      })
      .catch(async (e) => {
        message.error((await apiErrorMessageAsync(e, 'grader')) ?? 'Could not unassign the submission.');
      });
  };

  const toggleModal = () => {
    if (!props.submission.isFinalized) {
      setModalVisible(!modalVisible);
    }
  };

  const menuItems = props.graders.map((grader: string) => {
    return (
      <Select.Option key={grader} value={grader}>
        {grader}
      </Select.Option>
    );
  });

  const renderUnassign = (menu: React.ReactNode) => (
    <div>
      <div style={{ padding: '6px', cursor: 'pointer' }} onMouseDown={unassign}>
        <CloseOutlined /> Unassign
      </div>
      <Divider style={{ margin: '4px 0' }} />
      {menu}
    </div>
  );

  if (props.isCourseAdmin) {
    let graderDisplay;
    if (props.submission.grader === null) {
      graderDisplay = (
        <div onClick={toggleModal}>
          <Tag color={'geekblue'} style={{ cursor: 'pointer' }}>
            Assign
          </Tag>
        </div>
      );
    } else {
      graderDisplay = (
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <Avatar
            size="small"
            icon={<AuditOutlined />}
            shape="square"
            style={{ backgroundColor: consoleTheme.avatarBackground }}
          />
          <span style={{ width: '8px' }} />
          <Typography.Text
            onClick={toggleModal}
            style={{
              flex: 1,
              minWidth: 0,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              textDecoration: 'underline',
              textDecorationColor: '#ccc',
              cursor: 'pointer',
              color: consoleTheme.siderMenuItemColor,
            }}
          >
            {props.submission.isFinalized ? (
              <CPTooltip title={tooltips.grade.subInfo.unfinalizeToAssign} placement="right">
                <span>{props.submission.grader}</span>
              </CPTooltip>
            ) : (
              <CPTooltip title={tooltips.grade.subInfo.assignGrader} placement="right" hideThisOnHideTips={true}>
                <span>{props.submission.grader}</span>
              </CPTooltip>
            )}
          </Typography.Text>
        </div>
      );
    }

    const dropdown = (
      <Select
        value={props.submission.grader === null ? '' : props.submission.grader}
        style={{ width: '100%' }}
        disabled={props.submission.isFinalized}
        popupRender={renderUnassign}
        onChange={handleChange}
        showSearch
      >
        {menuItems}
      </Select>
    );

    return (
      <div>
        {graderDisplay}
        <Modal onCancel={toggleModal} open={modalVisible} footer={null} title="Select a grader">
          {dropdown}
        </Modal>
      </div>
    );
  } else {
    return (
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <Avatar
          size="small"
          icon={<AuditOutlined />}
          shape="square"
          style={{ backgroundColor: consoleTheme.avatarBackground }}
        />
        <span style={{ width: '8px' }} />
        <Typography.Text
          style={{
            flex: 1,
            minWidth: 0,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            color: consoleTheme.siderMenuItemColor,
          }}
        >
          {props.submission.grader === undefined ? 'unassigned' : props.submission.grader}
        </Typography.Text>
      </div>
    );
  }
};

/**********************************************************************************************************************/

export const Students = (props: {
  submission: AnonymousSubmissionType | StudentSubmissionType;
  isAnonymous: boolean;
}) => {
  const [showStudents, setShowStudents] = React.useState(!props.isAnonymous && props.submission.students !== undefined);
  const { consoleTheme } = React.useContext(ConsoleThemeContext);

  const reveal = () => {
    setShowStudents(true);
  };

  if (showStudents) {
    return (
      <Space orientation="vertical" size={4} style={{ width: '100%' }}>
        {props.submission.students!.map((student) => {
          return (
            <div key={student} style={{ display: 'flex', alignItems: 'center' }}>
              <Avatar
                size="small"
                icon={<UserOutlined />}
                shape="square"
                style={{ backgroundColor: consoleTheme.avatarBackground }}
              />
              <span style={{ width: '8px' }} />
              <Typography.Text
                style={{
                  flex: 1,
                  minWidth: 0,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  color: consoleTheme.subheaderStudents,
                }}
              >
                {student}
              </Typography.Text>
            </div>
          );
        })}
      </Space>
    );
  } else {
    if (props.submission.students === undefined) {
      return <Tag color={'geekblue'}>Anonymized</Tag>;
    } else {
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Tag color={'geekblue'} style={{ margin: 0 }}>
            Anonymized
          </Tag>
          <Button type="link" size="small" onClick={reveal} style={{ padding: 0, height: 'auto' }}>
            reveal
          </Button>
        </div>
      );
    }
  }
};

/******************************* Grader Regrade Info *******************************************/

interface IGraderRegradeProps {
  submission: AnonymousSubmissionType;
  graderEmail?: string;
  isCourseAdmin: boolean;
  onUpdateRegrade?: (
    submission: AnonymousSubmissionType,
    fields: Partial<AnonymousSubmissionType>,
  ) => Promise<AnonymousSubmissionType>;
}

const GraderRegrade = (props: IGraderRegradeProps) => {
  const { consoleTheme } = React.useContext(ConsoleThemeContext);
  const [responseText, setResponseText] = useState(props.submission.questionResponse ?? '');
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setLoading] = useState(false);

  const isClaimed = !!props.submission.questionResponder;
  const isClaimedByMe = props.submission.questionResponder === props.graderEmail;
  const isClosed = !props.submission.questionIsOpen;
  const hasResponse = !!props.submission.questionResponse;

  const canClaim = !isClaimed || isClaimedByMe || props.isCourseAdmin;
  const canRespond = isClaimedByMe && !isClosed;

  const handleClaim = async () => {
    if (!props.onUpdateRegrade) return;
    setLoading(true);
    try {
      await props.onUpdateRegrade(props.submission, {
        questionResponder: props.graderEmail,
        questionResponse: '',
        questionIsOpen: true,
      });
      message.success('Regrade claimed.');
    } catch (e) {
      message.error((await apiErrorMessageAsync(e, 'questionResponder')) ?? 'Could not claim the regrade.');
    } finally {
      setLoading(false);
    }
  };

  const handleRelease = async () => {
    if (!props.onUpdateRegrade) return;
    setLoading(true);
    try {
      await props.onUpdateRegrade(props.submission, {
        questionResponder: null,
        questionResponse: '',
        questionIsOpen: true,
      });
      message.success('Regrade released.');
    } catch (e) {
      message.error((await apiErrorMessageAsync(e, 'questionResponder')) ?? 'Could not release the regrade.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (closeAfter: boolean) => {
    if (!props.onUpdateRegrade) return;
    setLoading(true);
    try {
      await props.onUpdateRegrade(props.submission, {
        questionResponse: responseText,
        questionIsOpen: !closeAfter,
      });
      setIsEditing(false);
      message.success(closeAfter ? 'Response submitted and closed.' : 'Response saved.');
    } catch (e) {
      message.error((await apiErrorMessageAsync(e, 'questionResponse')) ?? 'Could not save the response.');
    } finally {
      setLoading(false);
    }
  };

  const handleReopen = async () => {
    if (!props.onUpdateRegrade) return;
    setLoading(true);
    try {
      await props.onUpdateRegrade(props.submission, { questionIsOpen: true });
      message.success('Regrade re-opened.');
    } catch (e) {
      message.error((await apiErrorMessageAsync(e, 'questionIsOpen')) ?? 'Could not re-open the regrade.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div
        style={{
          fontSize: 12,
          fontWeight: 600,
          textTransform: 'uppercase',
          color: consoleTheme.siderMenuItemColor,
          marginBottom: 8,
          marginTop: 8,
        }}
      >
        {props.submission.questionIsRegrade ? 'Regrade Request' : 'Student Question'}
      </div>
      <Card
        size="small"
        variant="borderless"
        style={{ backgroundColor: 'rgba(0,0,0,0.02)' }}
        styles={{ body: { padding: 12 } }}
      >
        <Space orientation="vertical" size="small" style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Tag color={isClosed ? 'green' : isClaimed ? 'blue' : 'orange'} style={{ margin: 0 }}>
              {isClosed ? 'Closed' : isClaimed ? `Claimed by ${props.submission.questionResponder}` : 'Open'}
            </Tag>
            {props.submission.questionDate && (
              <Text style={{ fontSize: 12, color: consoleTheme.siderMenuItemColor }}>
                <CodePostDate datetime={props.submission.questionDate} />
              </Text>
            )}
          </div>
          <Text style={{ fontSize: 13, whiteSpace: 'pre-wrap', color: consoleTheme.text }}>
            {props.submission.questionText}
          </Text>

          {/* Existing response */}
          {hasResponse && !isEditing && (
            <>
              <Divider style={{ margin: '4px 0' }} />
              <div>
                <Text style={{ fontSize: 12, color: consoleTheme.siderMenuItemColor, fontWeight: 600 }}>
                  {props.submission.questionResponder ?? 'Response'}
                </Text>
                {props.submission.responseDate && (
                  <Text style={{ fontSize: 12, color: consoleTheme.siderMenuItemColor, marginLeft: 8 }}>
                    <CodePostDate datetime={props.submission.responseDate} />
                  </Text>
                )}
              </div>
              <Text style={{ fontSize: 13, whiteSpace: 'pre-wrap', color: consoleTheme.text }}>
                {props.submission.questionResponse}
              </Text>
            </>
          )}

          {/* Response editor */}
          {isEditing && (
            <>
              <Divider style={{ margin: '4px 0' }} />
              <Input.TextArea
                value={responseText}
                onChange={(e) => setResponseText(e.target.value)}
                autoSize={{ minRows: 3, maxRows: 8 }}
                placeholder="Write your response..."
                style={{ fontSize: 12 }}
              />
              <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                <Button
                  size="small"
                  style={{ fontSize: 12, padding: '0 6px', height: 22 }}
                  onClick={() => {
                    setIsEditing(false);
                    setResponseText(props.submission.questionResponse ?? '');
                  }}
                >
                  Cancel
                </Button>
                <Button
                  size="small"
                  style={{ fontSize: 12, padding: '0 6px', height: 22 }}
                  loading={isLoading}
                  onClick={() => handleSubmit(false)}
                >
                  Save Draft
                </Button>
                <Button
                  type="primary"
                  size="small"
                  style={{ fontSize: 12, padding: '0 6px', height: 22 }}
                  loading={isLoading}
                  onClick={() => handleSubmit(true)}
                  disabled={!responseText.trim()}
                >
                  Submit &amp; Close
                </Button>
              </div>
            </>
          )}

          {/* Action buttons */}
          {props.onUpdateRegrade && (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', paddingTop: 2 }}>
              {!isClaimed && canClaim && !isClosed && (
                <Button
                  type="primary"
                  size="small"
                  style={{ fontSize: 12, padding: '0 6px', height: 22 }}
                  loading={isLoading}
                  onClick={handleClaim}
                >
                  Claim
                </Button>
              )}
              {isClaimedByMe && !isClosed && (
                <Button
                  size="small"
                  style={{ fontSize: 12, padding: '0 6px', height: 22 }}
                  loading={isLoading}
                  onClick={handleRelease}
                >
                  Release
                </Button>
              )}
              {canRespond && !isEditing && (
                <Button
                  type="primary"
                  size="small"
                  style={{ fontSize: 12, padding: '0 6px', height: 22 }}
                  onClick={() => setIsEditing(true)}
                >
                  {hasResponse ? 'Edit Response' : 'Respond'}
                </Button>
              )}
              {isClosed && (isClaimedByMe || props.isCourseAdmin) && (
                <Button
                  size="small"
                  style={{ fontSize: 12, padding: '0 6px', height: 22 }}
                  loading={isLoading}
                  onClick={handleReopen}
                >
                  Re-open
                </Button>
              )}
            </div>
          )}
        </Space>
      </Card>
    </div>
  );
};

/******************************* Student Question and Regrade option *******************************************/

interface IStudentRegradeProps {
  submission: StudentSubmissionType;
  assignment: AssignmentType;
  submitStudentQuestion?: (
    submission: StudentSubmissionType,
    text: string,
    isRegrade: boolean,
  ) => Promise<StudentSubmissionType>;
  deleteStudentQuestion?: (submission: StudentSubmissionType) => Promise<StudentSubmissionType>;
}

enum QUESTION_STATUS {
  NOT_SUBMITTED,
  UNCLAIMED,
  CLAIMED,
  RESPONDED,
}

const StudentRegrade = (props: IStudentRegradeProps) => {
  // *********************** STATE VARIABLES *************************
  const [isModalVisible, setModalVisible] = useState(false);
  const [questionText, setQuestionText] = useState(props.submission.questionText ? props.submission.questionText : '');
  const [questionIsRegrade, setQuestionIsRegrade] = useState(true);
  const [isLoading, setLoading] = useState(false);

  // *********************** STATE CHANGE FUNCTIONS *************************
  const changeQuestionText = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setQuestionText(event.target.value);
  };

  const submitQuestion = () => {
    if (props.submitStudentQuestion) {
      setLoading(true);
      props
        .submitStudentQuestion(props.submission, questionText, questionIsRegrade)
        .then(() => {
          setModalVisible(false);
          setLoading(false);
          message.success(`${questionIsRegrade ? 'Regrade Request' : 'Question'}  Submitted!`);
        })
        .catch(async (e) => {
          setLoading(false);
          message.error((await apiErrorMessageAsync(e, 'questionText')) ?? 'Could not submit your request.');
        });
    }
  };

  const deleteQuestion = () => {
    if (props.deleteStudentQuestion) {
      setLoading(true);
      props
        .deleteStudentQuestion(props.submission)
        .then(() => {
          setModalVisible(false);
          setLoading(false);
          message.success(`${questionIsRegrade ? 'Regrade Request' : 'Question'}  Deleted.`);
        })
        .catch(async (e) => {
          setLoading(false);
          message.error((await apiErrorMessageAsync(e, 'questionText')) ?? 'Could not delete your request.');
        });
    }
  };

  const confirmDelete = () => {
    confirm({
      title: 'Are you sure you want to delete this request?',
      onOk() {
        deleteQuestion();
      },
      onCancel() {
        return;
      },
    });
  };

  const toggleModalVisible = () => {
    setModalVisible(!isModalVisible);
  };

  const toggleIsRegrade = () => {
    setQuestionIsRegrade(!questionIsRegrade);
  };

  // *********************** RENDER *************************
  const regradeStatus = !props.submission.questionText
    ? QUESTION_STATUS.NOT_SUBMITTED
    : props.submission.questionResponse && !props.submission.questionIsOpen
      ? QUESTION_STATUS.RESPONDED
      : props.submission.questionResponder
        ? QUESTION_STATUS.CLAIMED
        : QUESTION_STATUS.UNCLAIMED;

  const buttonStyle = { textAlign: 'center' as const, paddingTop: 15 };
  const regradeTextStyle = { padidngTop: 10, fontWeight: 500 };

  const deadline = props.assignment.regradeDeadline
    ? `Deadline: ${dayjs(props.assignment.regradeDeadline).format('llll')}`
    : '';

  const cancelButton = (
    <CPButton key="cancel" cpType="secondary" onClick={toggleModalVisible}>
      Cancel
    </CPButton>
  );
  const submitButton = (
    <CPButton key="submit" cpType="primary" loading={isLoading} onClick={submitQuestion}>
      Submit
    </CPButton>
  );
  const deleteButton = (
    <CPButton key="delete" cpType="danger" loading={isLoading} onClick={confirmDelete}>
      Delete
    </CPButton>
  );

  switch (regradeStatus) {
    case QUESTION_STATUS.NOT_SUBMITTED: {
      // Case 0: Student has not submitted a question or regrade request
      if (props.assignment.regradeDeadline && Date.parse(props.assignment.regradeDeadline) <= Date.now()) {
        // Case 1: No regraded summited and deadline has passed
        return (
          <div style={buttonStyle}>
            <CPTooltip title={`Deadline for submitting a regrade has passed. ${deadline}`}>
              <CPButton cpType="secondary" icon={<MessageOutlined />} disabled={true}>
                Submit a regrade request
              </CPButton>
            </CPTooltip>
          </div>
        );
      }

      const instructions = (
        <div>
          {props.assignment.regradeInstructions === '' ? null : (
            <div style={{ marginBottom: '12px' }}>
              <ReactMarkdown>{props.assignment.regradeInstructions}</ReactMarkdown>
            </div>
          )}
          <div style={{ fontWeight: 600 }}>{deadline}</div>
        </div>
      );

      return (
        <Card
          styles={{ body: { padding: 12 } }}
          size="small"
          variant="borderless"
          style={{ backgroundColor: 'rgba(0,0,0,0.02)' }}
        >
          <Space orientation="vertical" style={{ width: '100%' }} align="center">
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Need clarification or a regrade?
            </Typography.Text>
            <CPButton
              cpType="secondary"
              size="small"
              icon={<MessageOutlined />}
              onClick={toggleModalVisible}
              style={{ width: '100%' }}
            >
              Submit Request
            </CPButton>
          </Space>
          <Modal
            onCancel={toggleModalVisible}
            open={isModalVisible}
            title="Submit a question or regrade request"
            footer={[cancelButton, submitButton]}
          >
            <Alert title={instructions} type="info" />
            <br />
            <Tabs
              defaultActiveKey="1"
              items={[
                {
                  key: '1',
                  label: 'Write',
                  children: (
                    <Input.TextArea
                      defaultValue={questionText}
                      onChange={changeQuestionText}
                      autoSize={{ minRows: 10, maxRows: 16 }}
                    />
                  ),
                },
                {
                  key: '2',
                  label: 'Preview',
                  children: <ReactMarkdown>{questionText}</ReactMarkdown>,
                },
              ]}
            />
            {props.assignment.allowRegradeRequests ? (
              <div style={{ paddingTop: 15, ...regradeTextStyle }}>
                Ask for a regrade: <Switch disabled={false} checked={questionIsRegrade} onChange={toggleIsRegrade} />
              </div>
            ) : (
              <div />
            )}
          </Modal>
        </Card>
      );
    }
    case QUESTION_STATUS.CLAIMED:
    case QUESTION_STATUS.UNCLAIMED:
      // Case 2: Student has submitted. No response yet.
      return (
        <div>
          <div style={buttonStyle}>
            <CPButton cpType="secondary" icon={<HistoryOutlined />} onClick={toggleModalVisible}>
              View submitted request
            </CPButton>
          </div>
          <Modal
            onCancel={toggleModalVisible}
            open={isModalVisible}
            title="The review of your request is in progress..."
            footer={regradeStatus ? [deleteButton, cancelButton] : [cancelButton]}
          >
            <div className="display-flex flex-direction-column">
              <div style={{ fontSize: 13, color: 'grey', marginBottom: 5 }}>
                {props.submission.students}
                &nbsp; &nbsp;
                <span style={{ fontSize: 12, color: '#ccc' }}>
                  {props.submission.questionDate ? <CodePostDate datetime={props.submission.questionDate} /> : ''}
                </span>
                <span style={{ fontSize: 12, color: '#25be85', fontWeight: 400, float: 'right' }}>
                  {props.submission.questionIsRegrade ? 'Regrade Requested' : ''}
                </span>
              </div>
              <span style={{ fontSize: 15, whiteSpace: 'pre-wrap' }}>{props.submission.questionText}</span>
            </div>
          </Modal>
        </div>
      );
    case QUESTION_STATUS.RESPONDED:
      // Case 3: Student has submitted and there is a response.
      return (
        <div>
          <div style={buttonStyle}>
            <CPButton cpType="primary" icon={<MailOutlined />} onClick={toggleModalVisible}>
              View Response
            </CPButton>
          </div>
          <Modal
            onCancel={toggleModalVisible}
            open={isModalVisible}
            title="View Question Response"
            footer={[cancelButton]}
          >
            <div className="display-flex flex-direction-column">
              <div style={{ fontSize: 13, color: 'grey', marginBottom: 5 }}>
                {props.submission.students}
                &nbsp; &nbsp;
                <span style={{ fontSize: 12, color: '#ccc' }}>
                  {props.submission.questionDate ? <CodePostDate datetime={props.submission.questionDate} /> : ''}
                </span>
                <span style={{ color: '#25be85', fontWeight: 400, float: 'right' }}>
                  {props.submission.questionIsRegrade ? 'Regrade Requested' : ''}
                </span>
              </div>
              <span style={{ fontSize: 15, whiteSpace: 'pre-wrap' }}>{props.submission.questionText}</span>
            </div>
            <Divider />
            <div className="display-flex flex-direction-column">
              <div style={{ fontSize: 13, color: 'grey', marginBottom: 5 }}>
                {props.submission.questionResponder}
                &nbsp; &nbsp;
                <span style={{ fontSize: 12, color: '#ccc' }}>
                  {props.submission.responseDate ? <CodePostDate datetime={props.submission.responseDate} /> : ''}
                </span>
              </div>
              <span style={{ fontSize: 15, whiteSpace: 'pre-wrap' }}>{props.submission.questionResponse}</span>
            </div>
          </Modal>
        </div>
      );
  }
};

const SubmissionInfoTooltip: React.FC<{
  submission?: AnonymousSubmissionType | StudentSubmissionType;
  assignment?: AssignmentType;
}> = ({ submission, assignment }) => {
  let badge = null;

  if (submission && assignment && assignment.uploadDueDate) {
    const two_hours = 3.6e6 * 2; // ms grace period
    const isLate =
      submission.dateUploaded && Date.parse(submission.dateUploaded) > Date.parse(assignment.uploadDueDate) + two_hours;

    if (isLate) {
      badge = (
        <AntBadge
          count={'LATE'}
          style={{
            // White text needs the darker red to clear AA
            backgroundColor: '#cf1322',
            color: '#fff',
            boxShadow: '0 0 0 1px #d9d9d9 inset',
            fontSize: '12px',
            lineHeight: '18px',
            padding: '0 4px',
          }}
        />
      );
    }
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span>Submission Info</span>
      {badge}
      <span style={{ opacity: 0.7 }}>({osControlKey()} + Shift + E)</span>
    </div>
  );
};

export { SubmissionInfo, SubmissionInfoTooltip };
export type { SubmissionInfoMode };
