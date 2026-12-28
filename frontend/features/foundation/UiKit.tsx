import { useState } from 'react';
import { ArrowRight, Bell, Layers3, LayoutGrid, MessageCircle, Tag } from 'lucide-react';
import { Navigate, useParams } from 'react-router';
import { AppShell, type NavigationItem } from '@/components/layout/AppShell';
import { PageEnter } from '@/components/motion/primitives';
import { BrandLoader, Skeleton } from '@/components/ui/brand-loader';
import { Button } from '@/components/ui/button';
import { Card, CardHeading } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Feedback, StatusLabel } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { Checklist, ProgressMeter, WorkspaceCover } from '@/components/ui/workspace';

const sections: readonly NavigationItem[] = [
  { to: '/foundation/ui', label: 'Components', icon: LayoutGrid },
  { to: '/foundation/ui/forms', label: 'Forms', icon: Layers3 },
  { to: '/foundation/ui/states', label: 'Feedback', icon: MessageCircle },
];

const colors = [
  ['Primary', '--color-primary'],
  ['Pear', '--color-accent'],
  ['Terracotta', '--color-terracotta'],
  ['Travel', '--color-travel'],
  ['IOU', '--color-iou'],
  ['Success', '--color-success'],
  ['Warning', '--color-warning'],
  ['Danger', '--color-danger'],
] as const;

function Components() {
  const [count, setCount] = useState(0);
  const { notify } = useToast();
  const [tasks, setTasks] = useState([
    { id: 'groceries', label: 'Get groceries', checked: true },
    { id: 'kitchen', label: 'Clean the kitchen', checked: false },
    { id: 'plants', label: 'Water the plants', checked: false },
  ]);
  return (
    <PageEnter>
      <div className="kit-intro">
        <div>
          <h1>Components</h1>
          <p>Local component previews with sample data. No server records are created.</p>
        </div>
      </div>
      <div className="kit-grid">
        <section className="kit-span kit-workspaces" aria-labelledby="workspace-examples">
          <h2 id="workspace-examples">Workspace cards</h2>
          <div className="kit-workspace-grid">
            <WorkspaceCover
              type="living"
              title="The apartment"
              members={['Aditi Rao', 'Dev Shah', 'Mira Sen']}
            >
              <ProgressMeter
                label="Weekly chores"
                value={tasks.filter((task) => task.checked).length}
                total={tasks.length}
              />
            </WorkspaceCover>
            <WorkspaceCover
              type="travel"
              title="Pondicherry weekend"
              image="/images/hero/cafe.webp"
              members={['Riya Sen', 'Aarav Rao', 'Nila Shah', 'Dev Shah']}
            >
              <StatusLabel kind="empty">Planning stage</StatusLabel>
            </WorkspaceCover>
          </div>
        </section>
        <Card className="kit-span">
          <CardHeading>Interactive checklist</CardHeading>
          <Checklist
            items={tasks}
            onToggle={(id) =>
              setTasks((current) =>
                current.map((task) =>
                  task.id === id ? { ...task, checked: !task.checked } : task,
                ),
              )
            }
          />
          <ProgressMeter
            label="Checklist progress"
            value={tasks.filter((task) => task.checked).length}
            total={tasks.length}
          />
        </Card>
        <Card className="kit-span">
          <CardHeading>Colour palette</CardHeading>
          <div className="kit-swatches">
            {colors.map(([label, token]) => (
              <div key={token} className="kit-swatch">
                <span style={{ background: `var(${token})` }} aria-hidden="true" />
                <strong>{label}</strong>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeading>Typography</CardHeading>
          <div className="kit-type-sample">
            <span className="kit-display">Together.</span>
            <strong>Plus Jakarta Sans</strong>
            <p>Inter keeps everyday tasks readable and clear.</p>
          </div>
        </Card>
        <Card>
          <CardHeading>Buttons & states</CardHeading>
          <div className="kit-button-row">
            <Button onClick={() => setCount((value) => value + 1)}>Primary</Button>
            <Button variant="outline" onClick={() => setCount(0)}>
              Reset
            </Button>
            <Button variant="accent" onClick={() => setCount((value) => value + 1)}>
              Accent
            </Button>
            <Button variant="terracotta" onClick={() => setCount((value) => value + 1)}>
              Warm
            </Button>
            <Button loading>Saving…</Button>
            <Button disabled>Disabled</Button>
          </div>
          <p className="kit-caption tabular-nums" role="status">
            Local action count: {count}
          </p>
        </Card>
        <Card className="kit-span">
          <CardHeading>Dialog, bottom sheet & toast</CardHeading>
          <p>
            A focus-managed overlay with a visible title, Escape dismissal and a mobile bottom sheet
            layout, paired with live-region toast notifications.
          </p>
          <div className="kit-button-row">
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline">
                  Open dialog <ArrowRight size={18} aria-hidden="true" />
                </Button>
              </DialogTrigger>
              <DialogContent
                title="Dialog preview"
                description="This only demonstrates the overlay. No workspace is created or saved."
              >
                <div className="kit-dialog-body">
                  <Tag size={30} strokeWidth={1.6} aria-hidden="true" />
                  <p>Use a dialog for focused decisions and short forms.</p>
                </div>
                <div className="kit-button-row">
                  <DialogClose asChild>
                    <Button>Close preview</Button>
                  </DialogClose>
                </div>
              </DialogContent>
            </Dialog>
            <Button
              variant="ghost"
              onClick={() =>
                notify({
                  kind: 'success',
                  title: 'Preview notification',
                  description: 'No real data was modified.',
                })
              }
            >
              <Bell size={16} aria-hidden="true" /> Show toast
            </Button>
          </div>
        </Card>
      </div>
    </PageEnter>
  );
}

function Forms() {
  const [name, setName] = useState('');
  const [type, setType] = useState('living');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [preview, setPreview] = useState<{ name: string; type: string; note: string } | null>(null);
  const error = submitted && name.trim().length < 3 ? 'Enter at least 3 characters.' : undefined;
  return (
    <PageEnter>
      <div className="kit-intro">
        <div>
          <h1>Forms</h1>
          <p>
            Accessible labels, hints, error states and native controls. The form only updates this
            local preview.
          </p>
        </div>
      </div>
      <div className="kit-grid">
        <Card>
          <CardHeading>Form preview</CardHeading>
          <form
            className="kit-form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitted(true);
              if (name.trim().length >= 3)
                setPreview({ name: name.trim(), type, note: note.trim() });
            }}
          >
            <Field label="Space name" hint="At least 3 characters." error={error}>
              {(attrs) => (
                <Input
                  {...attrs}
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setPreview(null);
                  }}
                  placeholder="e.g. Weekend away…"
                  maxLength={60}
                  required
                />
              )}
            </Field>
            <Field label="Space type">
              {(attrs) => (
                <Select
                  {...attrs}
                  value={type}
                  onChange={(event) => {
                    setType(event.target.value);
                    setPreview(null);
                  }}
                >
                  <option value="living">Shared living</option>
                  <option value="travel">Group travel</option>
                </Select>
              )}
            </Field>
            <Field label="Description" hint="Optional preview text; not saved.">
              {(attrs) => (
                <Textarea
                  {...attrs}
                  value={note}
                  onChange={(event) => {
                    setNote(event.target.value);
                    setPreview(null);
                  }}
                  placeholder="What is this space for?…"
                  maxLength={160}
                  rows={4}
                />
              )}
            </Field>
            <Button type="submit">Update preview</Button>
          </form>
        </Card>
        <Card>
          <CardHeading>Local result</CardHeading>
          {preview ? (
            <div className="kit-result" role="status">
              <StatusLabel kind="success">Preview updated</StatusLabel>
              <h3>{preview.name}</h3>
              <p>{preview.type === 'living' ? 'Shared living' : 'Group travel'}</p>
              {preview.note && <p>{preview.note}</p>}
              <p className="kit-caption">Not saved to a server.</p>
            </div>
          ) : (
            <Feedback
              kind="empty"
              title="No preview yet"
              description="Enter a name and update the local preview."
            />
          )}
        </Card>
      </div>
    </PageEnter>
  );
}

function States() {
  return (
    <PageEnter>
      <div className="kit-intro">
        <div>
          <h1>Feedback</h1>
          <p>
            Signature loading motion, skeletons and example states for future authenticated
            workflows — never a claim about the current connection or records.
          </p>
        </div>
      </div>
      <div className="kit-grid">
        <Card>
          <CardHeading>Signature K-mark loader</CardHeading>
          <BrandLoader
            variant="inline"
            label="Finishing secure sign-in…"
            detail="Derived directly from the original Kinspace K mark."
          />
        </Card>
        <Card>
          <CardHeading>Skeleton placeholders</CardHeading>
          <div className="kit-skeleton-stack">
            <Skeleton className="h-5 w-2/5" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </Card>
        <Card>
          <CardHeading>Empty and loading</CardHeading>
          <Feedback
            kind="empty"
            title="Nothing here yet"
            description="Explain what will appear and the next available action."
          />
          <Feedback
            kind="loading"
            title="Loading space"
            description="Wait for the server response before displaying a result."
          />
        </Card>
        <Card>
          <CardHeading>Failure and recovery</CardHeading>
          <Feedback
            kind="error"
            title="Could not load data"
            description="Explain the failure and offer retry when appropriate."
          />
          <Feedback
            kind="offline"
            title="Connection unavailable"
            description="Do not pretend that an offline change was saved."
          />
        </Card>
        <Card>
          <CardHeading>Private and permitted</CardHeading>
          <Feedback
            kind="permission"
            title="Access restricted"
            description="Do not disclose private or cross-workspace information."
          />
          <Feedback
            kind="success"
            title="Action confirmed"
            description="Only use after the real operation has succeeded."
          />
        </Card>
        <Card>
          <CardHeading>Status labels</CardHeading>
          <div className="kit-button-row">
            <StatusLabel kind="empty" />
            <StatusLabel kind="loading" />
            <StatusLabel kind="error" />
            <StatusLabel kind="offline" />
            <StatusLabel kind="permission" />
            <StatusLabel kind="success" />
          </div>
        </Card>
      </div>
    </PageEnter>
  );
}

export function UiKit() {
  const { section } = useParams();
  if (section && section !== 'forms' && section !== 'states')
    return <Navigate replace to="/foundation/ui" />;
  return (
    <AppShell context="UI foundation" items={sections}>
      {section === 'forms' ? <Forms /> : section === 'states' ? <States /> : <Components />}
    </AppShell>
  );
}
