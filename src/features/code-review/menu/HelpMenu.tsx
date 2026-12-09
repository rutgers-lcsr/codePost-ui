// Copyright © 2026 Rutgers, the State University of New Jersey. All rights reserved except as defined by the Rutgers Non-Commercial License, included with this software.
import * as React from 'react';
import { Typography, Divider, Descriptions, Card } from 'antd';
import { QuestionCircleOutlined, ThunderboltOutlined, BookOutlined } from '@ant-design/icons';
import { ConsoleThemeContext, consoleThemes } from '../../../styles/abstracts/_console-theme-context';
import shortcuts from '../keyboard_shortcuts';
import { IShortcutCategory } from '../KeyboardShortcuts';
import { usePermissionsStore, selectCaps } from '../../../stores/usePermissionsStore';
import { OS, getOperatingSystem, osControlKey } from '../../../components/core/operatingSystem';

const { Title, Paragraph, Text } = Typography;

// The shortcut list names keys by token; show what is printed on this user's keyboard
const KEY_LABELS: Record<string, string> = { SHIFT: 'Shift', ENTER: 'Enter', ESCAPE: 'Esc', UP: '↑', DOWN: '↓' };
const keyLabel = (key: string) => {
  if (key === 'COMMAND') return osControlKey();
  if (key === 'ALT') return getOperatingSystem() === OS.MAC ? '⌥' : 'Alt';
  return KEY_LABELS[key] ?? (key.length === 1 ? key.toUpperCase() : key);
};

export const HelpMenuTitle = () => {
  return (
    <span>
      <QuestionCircleOutlined style={{ marginRight: '10px' }} />
      Help
    </span>
  );
};

const HelpMenu = () => {
  const { consoleTheme } = React.useContext(ConsoleThemeContext);
  const isLight = consoleTheme === consoleThemes.light;
  const theme = consoleTheme;

  // Overlay isStudent with capability from store
  const capGradeSubmission = usePermissionsStore((s) => {
    const subKey = Object.keys(s.cache).find((k) => k.startsWith('submission:'));
    if (!subKey) return undefined;
    return selectCaps(s, subKey).grade_submission;
  });
  const isStudent = capGradeSubmission === false;

  return (
    <div
      style={{
        height: '100%',
        overflowY: 'auto',
        padding: '20px',
        backgroundColor: theme.siderBg,
        color: theme.text,
      }}
    >
      <Title level={4} style={{ color: theme.text }}>
        <BookOutlined /> {isStudent ? 'Student Help' : 'Grader Help'}
      </Title>
      <Paragraph style={{ color: theme.text }}>
        {isStudent
          ? 'Welcome to the code console! Here are some resources to help you review your code.'
          : 'Welcome to the grading console! Here are some resources to help you grade efficiently.'}
      </Paragraph>

      <Divider style={{ borderColor: theme.codeBorder }} />

      <Title level={5} style={{ color: theme.text }}>
        <ThunderboltOutlined /> Keyboard Shortcuts
      </Title>

      {shortcuts
        .filter((category: IShortcutCategory) => (isStudent ? !category.graderOnly : true))
        .map((category: IShortcutCategory, index: number) => (
          <Card
            key={index}
            size="small"
            title={category.category}
            style={{
              marginBottom: '10px',
              backgroundColor: isLight ? '#fff' : '#333',
              borderColor: theme.codeBorder,
            }}
            headStyle={{ color: theme.text }}
            bodyStyle={{ padding: '10px' }}
          >
            <Descriptions column={1} size="small">
              {category.shortcuts.map((shortcut, sIndex) => (
                <Descriptions.Item key={sIndex} label={<span style={{ color: theme.text }}>{shortcut.name}</span>}>
                  {shortcut.keys.map((k, kIndex) =>
                    k === 'SLASH' ? (
                      <span key={kIndex} style={{ color: theme.text, margin: '0 4px' }}>
                        or
                      </span>
                    ) : (
                      <Text code key={kIndex} style={{ color: theme.text }}>
                        {keyLabel(k)}
                      </Text>
                    ),
                  )}
                </Descriptions.Item>
              ))}
            </Descriptions>
          </Card>
        ))}

      {!isStudent && (
        <>
          <Divider style={{ borderColor: theme.codeBorder }} />

          <Title level={5} style={{ color: theme.text }}>
            Grading Tips
          </Title>
          <ul style={{ paddingLeft: '20px' }}>
            <li>
              Use <strong>Pinned Comments</strong> (Ctrl+Shift+H) to save frequently used feedback.
            </li>
            <li>
              Switch between files quickly using <strong>Alt + [</strong> or <strong>Alt + ]</strong>.
            </li>
            <li>
              Use the <strong>Rubric</strong> tab (Ctrl+Shift+G) to apply structured grading criteria.
            </li>
          </ul>
        </>
      )}
    </div>
  );
};

export default HelpMenu;
