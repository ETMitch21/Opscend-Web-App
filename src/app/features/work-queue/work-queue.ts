
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ViewEncapsulation,
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatSelectModule } from '@angular/material/select';
import { MatMenuModule } from '@angular/material/menu';
import { OpsSearch } from '../../core/ui/ops-search/index';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  AlertTriangle,
  BellRing,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  CircleDot,
  ClipboardCheck,
  Clock3,
  ExternalLink,
  FileText,
  ListTodo,
  Loader2,
  MailWarning,
  MessageSquare,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  UserRoundX,
  Users,
  Wrench,
  X,
  type LucideIconData,
  OpscendIconComponent,
} from '../../core/ui/opscend-icon/index';

import { ToastService } from '../../core/toast/toast-service';
import { AppointmentsStore } from '../../core/appointments/appointments.store';
import { OrdersService } from '../../core/orders/orders-service';
import {
  CreateWorkQueueItemPayload,
  WorkQueueAssignee,
  WorkQueueHistoryEntry,
  WorkQueueItem,
  WorkQueueListParams,
  WorkQueuePriority,
  WorkQueueReport,
  WorkQueueReportRange,
  WorkQueueSourceType,
  WorkQueueSummary,
} from '../../core/work-queue/model';
import { WorkQueueService } from '../../core/work-queue/service';

type QueueView = 'open' | 'mine' | 'snoozed' | 'completed' | 'performance';
type QueuePriorityFilter = 'all' | WorkQueuePriority;
type QueueSourceFilter = 'all' | WorkQueueSourceType;
type QueueAssignmentFilter = 'all' | 'unassigned' | string;
type QueueDueFilter = 'all' | 'overdue' | 'today';

interface QueueViewOption {
  key: QueueView;
  label: string;
}

interface TaskDraft {
  title: string;
  description: string;
  category: string;
  priority: WorkQueuePriority;
  assignedToUserId: string;
  dueAt: string;
}

@Component({
  selector: 'app-work-queue',
  standalone: true,
  imports: [CommonModule, FormsModule, OpscendIconComponent, MatSelectModule, MatMenuModule, OpsSearch],
  templateUrl: './work-queue.html',
  styleUrl: './work-queue.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkQueue implements OnInit, OnDestroy {
  private readonly workQueueService = inject(WorkQueueService);
  private readonly appointmentsStore = inject(AppointmentsStore);
  private readonly ordersService = inject(OrdersService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly icons = {
    AlertTriangle,
    BellRing,
    BookOpen,
    CalendarClock,
    Check,
    CheckCircle2,
      CircleDot,
    ClipboardCheck,
    Clock3,
    ExternalLink,
    FileText,
      ListTodo,
    Loader2,
    MailWarning,
    MessageSquare,
    PackageCheck,
    Pencil,
    Plus,
    RefreshCw,
    RotateCcw,
    Search,
    UserRoundX,
    Users,
    Wrench,
    X,
  };

  readonly views: ReadonlyArray<QueueViewOption> = [
    { key: 'open', label: 'Open' },
    { key: 'mine', label: 'Assigned to me' },
    { key: 'snoozed', label: 'Snoozed' },
    { key: 'completed', label: 'Completed' },
    { key: 'performance', label: 'Performance' },
  ];

  readonly priorityOptions: ReadonlyArray<{
    value: QueuePriorityFilter;
    label: string;
  }> = [
    { value: 'all', label: 'All priorities' },
    { value: 'urgent', label: 'Urgent' },
    { value: 'high', label: 'High' },
    { value: 'normal', label: 'Normal' },
    { value: 'low', label: 'Low' },
  ];

  readonly sourceOptions: ReadonlyArray<{
    value: QueueSourceFilter;
    label: string;
  }> = [
    { value: 'all', label: 'All sources' },
    { value: 'manual', label: 'Manual tasks' },
    { value: 'repair', label: 'Repairs' },
    { value: 'quote', label: 'Quotes' },
    { value: 'order', label: 'Orders' },
    { value: 'appointment', label: 'Appointments' },
    { value: 'communication', label: 'Communications' },
  ];

  readonly reportRangeOptions: ReadonlyArray<{
    value: WorkQueueReportRange;
    label: string;
  }> = [
    { value: '7d', label: '7 days' },
    { value: '30d', label: '30 days' },
    { value: '90d', label: '90 days' },
    { value: '365d', label: '1 year' },
  ];

  readonly dueOptions: ReadonlyArray<{
    value: QueueDueFilter;
    label: string;
  }> = [
    { value: 'all', label: 'All due dates' },
    { value: 'overdue', label: 'Overdue' },
    { value: 'today', label: 'Due today' },
  ];

  readonly items = signal<WorkQueueItem[]>([]);
  readonly assignees = signal<WorkQueueAssignee[]>([]);
  readonly summary = signal<WorkQueueSummary | null>(null);
  readonly report = signal<WorkQueueReport | null>(null);
  readonly reportLoading = signal(false);
  readonly reportError = signal<string | null>(null);
  readonly reportRange = signal<WorkQueueReportRange>('30d');
  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly error = signal<string | null>(null);
  readonly workingItemId = signal<string | null>(null);
  readonly nextCursor = signal<string | null>(null);
  readonly loadingMore = signal(false);

  readonly activeView = signal<QueueView>('open');
  readonly searchQuery = signal('');
  readonly priorityFilter = signal<QueuePriorityFilter>('all');
  readonly sourceFilter = signal<QueueSourceFilter>('all');
  readonly assignmentFilter = signal<QueueAssignmentFilter>('all');
  readonly dueFilter = signal<QueueDueFilter>('all');

  readonly taskModalOpen = signal(false);
  readonly editingItem = signal<WorkQueueItem | null>(null);
  readonly taskSaving = signal(false);

  readonly resolutionModalOpen = signal(false);
  readonly resolvingItem = signal<WorkQueueItem | null>(null);
  readonly resolutionNote = signal('');
  readonly resolutionSaving = signal(false);

  readonly appointmentActionModalOpen = signal(false);
  readonly appointmentActionItem = signal<WorkQueueItem | null>(null);
  readonly appointmentActionSaving = signal(false);

  readonly orderActionModalOpen = signal(false);
  readonly orderActionItem = signal<WorkQueueItem | null>(null);
  readonly orderActionSaving = signal(false);

  readonly snoozeMenuItemId = signal<string | null>(null);
  readonly actionMenuItemId = signal<string | null>(null);
  readonly nowTick = signal(Date.now());

  taskDraft: TaskDraft = this.emptyTaskDraft();

  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private clockTimer: ReturnType<typeof setInterval> | null = null;

  readonly activeCount = computed(() => this.summary()?.counts.open ?? 0);
  readonly resultLabel = computed(() => {
    if (this.activeView() === 'performance') {
      return `Last ${this.report()?.range.days ?? 30} days`;
    }

    const count = this.items().length;
    return `${count} item${count === 1 ? '' : 's'}`;
  });

  readonly hasFilters = computed(
    () =>
      Boolean(this.searchQuery().trim()) ||
      this.priorityFilter() !== 'all' ||
      this.sourceFilter() !== 'all' ||
      this.assignmentFilter() !== 'all' ||
      this.dueFilter() !== 'all',
  );

  ngOnInit(): void {
    this.clockTimer = setInterval(() => {
      this.nowTick.set(Date.now());
    }, 1000);

    void this.loadAll();
  }

  ngOnDestroy(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }

    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
  }

  async loadAll(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    const [summaryResult, assigneeResult, listResult] = await Promise.allSettled([
      firstValueFrom(this.workQueueService.getSummary()),
      firstValueFrom(this.workQueueService.listAssignees()),
      this.loadItems(),
    ]);

    if (summaryResult.status === 'fulfilled') {
      this.summary.set(summaryResult.value.data);
    }

    if (assigneeResult.status === 'fulfilled') {
      this.assignees.set(assigneeResult.value.data ?? []);
    }

    if (listResult.status === 'rejected') {
      this.error.set('The work queue could not be loaded. Please try again.');
    }

    this.loading.set(false);
  }

  async refresh(): Promise<void> {
    if (this.refreshing()) return;

    this.refreshing.set(true);

    try {
      const summaryPromise = firstValueFrom(this.workQueueService.getSummary());
      const contentPromise =
        this.activeView() === 'performance'
          ? this.loadReport()
          : this.loadItems();

      const [summary] = await Promise.all([summaryPromise, contentPromise]);
      this.summary.set(summary.data);
    } catch (error) {
      console.error('Work queue refresh failed.', error);
      this.toast.error('Refresh failed', 'The work queue could not be refreshed.');
    } finally {
      this.refreshing.set(false);
    }
  }

  async setView(view: QueueView): Promise<void> {
    this.activeView.set(view);
    this.snoozeMenuItemId.set(null);
    this.actionMenuItemId.set(null);

    if (view === 'performance') {
      await this.loadReport();
      return;
    }

    await this.loadItems();
  }

  async setReportRange(range: WorkQueueReportRange): Promise<void> {
    if (this.reportRange() === range && this.report() && !this.reportError()) return;
    this.reportRange.set(range);
    await this.loadReport();
  }

  onSearchInput(value: string): void {
    this.searchQuery.set(value);

    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }

    this.searchTimer = setTimeout(() => {
      void this.loadItems();
    }, 300);
  }

  async applyFilters(): Promise<void> {
    await this.loadItems();
  }

  async clearFilters(): Promise<void> {
    this.searchQuery.set('');
    this.priorityFilter.set('all');
    this.sourceFilter.set('all');
    this.assignmentFilter.set('all');
    this.dueFilter.set('all');
    await this.loadItems();
  }

  async showSummary(
    view: QueueView,
    filter: 'all' | 'urgent' | 'overdue' | 'today' | 'unassigned' = 'all',
  ): Promise<void> {
    this.activeView.set(view);
    this.searchQuery.set('');
    this.priorityFilter.set(filter === 'urgent' ? 'urgent' : 'all');
    this.sourceFilter.set('all');
    this.assignmentFilter.set(filter === 'unassigned' ? 'unassigned' : 'all');
    this.dueFilter.set(
      filter === 'overdue'
        ? 'overdue'
        : filter === 'today'
          ? 'today'
          : 'all',
    );
    this.snoozeMenuItemId.set(null);
    this.actionMenuItemId.set(null);
    await this.loadItems();
  }

  openCreateTask(): void {
    this.editingItem.set(null);
    this.taskDraft = this.emptyTaskDraft();
    this.taskModalOpen.set(true);
  }

  openEditTask(item: WorkQueueItem): void {
    if (item.automatic) return;

    this.actionMenuItemId.set(null);
    this.editingItem.set(item);
    this.taskDraft = {
      title: item.title,
      description: item.description ?? '',
      category: item.category,
      priority: item.priority,
      assignedToUserId: item.assignedToUserId ?? '',
      dueAt: this.toDateTimeLocal(item.dueAt),
    };
    this.taskModalOpen.set(true);
  }

  closeTaskModal(): void {
    if (this.taskSaving()) return;
    this.taskModalOpen.set(false);
    this.editingItem.set(null);
  }

  async saveTask(): Promise<void> {
    const title = this.taskDraft.title.trim();
    if (!title || this.taskSaving()) return;

    this.taskSaving.set(true);

    try {
      const payload: CreateWorkQueueItemPayload = {
        title,
        description: this.taskDraft.description.trim() || null,
        category: this.taskDraft.category.trim() || 'Manual task',
        priority: this.taskDraft.priority,
        assignedToUserId: this.taskDraft.assignedToUserId || null,
        dueAt: this.taskDraft.dueAt
          ? new Date(this.taskDraft.dueAt).toISOString()
          : null,
      };

      const editing = this.editingItem();

      if (editing) {
        await firstValueFrom(
          this.workQueueService.update(editing.id, payload),
        );
        this.toast.success('Task updated', title);
      } else {
        await firstValueFrom(this.workQueueService.create(payload));
        this.toast.success('Task created', title);
      }

      this.taskModalOpen.set(false);
      this.editingItem.set(null);
      await this.refresh();
    } catch (error) {
      console.error('Work queue task could not be saved.', error);
      this.toast.error('Task not saved', 'Please review the task and try again.');
    } finally {
      this.taskSaving.set(false);
    }
  }

  async updateAssignment(item: WorkQueueItem, value: string): Promise<void> {
    await this.runItemAction(item, async () => {
      await firstValueFrom(
        this.workQueueService.update(item.id, {
          assignedToUserId: value || null,
        }),
      );
      this.toast.success(
        'Assignment updated',
        value
          ? `Assigned to ${this.assigneeName(value)}.`
          : 'The item is now unassigned.',
      );
    });
  }

  async updatePriority(
    item: WorkQueueItem,
    priority: WorkQueuePriority,
  ): Promise<void> {
    if (item.priority === priority) return;

    await this.runItemAction(item, async () => {
      await firstValueFrom(
        this.workQueueService.update(item.id, { priority }),
      );
    });
  }

  async startItem(item: WorkQueueItem): Promise<void> {
    if (item.automatic || item.sourceType !== 'manual') return;

    const isResume =
      item.status === 'snoozed' ||
      (item.timerAccumulatedSeconds ?? 0) > 0;

    await this.runItemAction(item, async () => {
      await firstValueFrom(this.workQueueService.start(item.id));
      this.toast.success(
        isResume ? 'Work resumed' : 'Work started',
        item.title,
      );
    });
  }

  openResolutionModal(item: WorkQueueItem): void {
    this.resolvingItem.set(item);
    this.resolutionNote.set('');
    this.resolutionModalOpen.set(true);
  }

  closeResolutionModal(): void {
    if (this.resolutionSaving()) return;
    this.resolutionModalOpen.set(false);
    this.resolvingItem.set(null);
    this.resolutionNote.set('');
  }

  async completeItem(): Promise<void> {
    const item = this.resolvingItem();
    if (!item || this.resolutionSaving()) return;

    this.resolutionSaving.set(true);

    try {
      await firstValueFrom(
        this.workQueueService.complete(item.id, {
          resolutionNote: this.resolutionNote().trim() || null,
        }),
      );
      this.toast.success('Item completed', item.title);
      this.resolutionModalOpen.set(false);
      this.resolvingItem.set(null);
      this.resolutionNote.set('');
      await this.refresh();
    } catch (error) {
      console.error('Work queue item could not be completed.', error);
      this.toast.error('Item not completed', 'Please try again.');
    } finally {
      this.resolutionSaving.set(false);
    }
  }

  isManualItem(item: WorkQueueItem): boolean {
    return !item.automatic && item.sourceType === 'manual';
  }

  hasTrackedTime(item: WorkQueueItem): boolean {
    return Boolean(
      this.isManualItem(item) &&
        (item.timerStartedAt || (item.timerAccumulatedSeconds ?? 0) > 0),
    );
  }

  timerElapsedSeconds(item: WorkQueueItem): number {
    const accumulated = Math.max(0, item.timerAccumulatedSeconds ?? 0);

    if (item.status !== 'in_progress' || !item.timerStartedAt) {
      return accumulated;
    }

    const activeSeconds = Math.max(
      0,
      Math.floor(
        (this.nowTick() - new Date(item.timerStartedAt).getTime()) / 1000,
      ),
    );

    return accumulated + activeSeconds;
  }

  timerElapsedLabel(item: WorkQueueItem): string {
    const total = this.timerElapsedSeconds(item);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;

    if (hours > 0) {
      return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }

    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  timerHeading(item: WorkQueueItem): string {
    switch (item.status) {
      case 'in_progress':
        return 'Work in progress';
      case 'snoozed':
        return 'Timer paused';
      case 'completed':
      case 'dismissed':
      case 'resolved':
        return 'Time tracked';
      default:
        return 'Previous work time';
    }
  }

  timerSubheading(item: WorkQueueItem): string {
    if (item.status === 'in_progress' && item.timerStartedAt) {
      const starter = item.timerStartedBy?.name?.trim();
      const startedAt = this.formatTimeOnly(item.timerStartedAt);
      return starter
        ? `Started by ${starter} at ${startedAt}`
        : `Started at ${startedAt}`;
    }

    if (item.status === 'snoozed' && item.snoozedUntil) {
      return `Paused until ${this.formatDateTime(item.snoozedUntil)}`;
    }

    if (item.status === 'completed') {
      return 'Final elapsed time retained with this task.';
    }

    return 'Start or resume when work continues.';
  }

  timerPanelClass(item: WorkQueueItem): string {
    switch (item.status) {
      case 'in_progress':
        return 'border-blue-200 bg-blue-50/70';
      case 'snoozed':
        return 'border-amber-200 bg-amber-50/70';
      case 'completed':
        return 'border-emerald-200 bg-emerald-50/70';
      default:
        return 'border-slate-200 bg-slate-50';
    }
  }

  reportDailyMax(): number {
    return Math.max(1, ...(this.report()?.daily.map((point) => point.closed) ?? [1]));
  }

  reportDailyBarHeight(closed: number): number {
    if (closed <= 0) return 0;
    return Math.max(4, Math.round((closed / this.reportDailyMax()) * 100));
  }

  reportDateLabel(value: string): string {
    const date = new Date(`${value}T12:00:00`);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
    }).format(date);
  }

  reportDateTickVisible(index: number, total: number): boolean {
    if (total <= 14) return true;
    const interval = total <= 31 ? 5 : total <= 100 ? 15 : 60;
    return index === 0 || index === total - 1 || index % interval === 0;
  }

  formatDuration(totalSeconds: number): string {
    const safeSeconds = Math.max(0, Math.round(totalSeconds || 0));
    const hours = Math.floor(safeSeconds / 3600);
    const minutes = Math.floor((safeSeconds % 3600) / 60);

    if (hours > 0) return `${hours}h ${minutes}m`;
    if (minutes > 0) return `${minutes}m`;
    return `${safeSeconds}s`;
  }

  workloadMax(): number {
    return Math.max(1, ...(this.report()?.workload.map((row) => row.active) ?? [1]));
  }

  workloadWidth(active: number): number {
    if (active <= 0) return 0;
    return Math.max(3, Math.round((active / this.workloadMax()) * 100));
  }

  sourceTotal(sourceType: WorkQueueSourceType): number {
    const source = this.report()?.sources.find((row) => row.sourceType === sourceType);
    return (source?.active ?? 0) + (source?.closed ?? 0);
  }

  sourceMax(): number {
    return Math.max(
      1,
      ...(this.report()?.sources.map((row) => row.active + row.closed) ?? [1]),
    );
  }

  sourceWidth(sourceType: WorkQueueSourceType): number {
    const total = this.sourceTotal(sourceType);
    if (total <= 0) return 0;
    return Math.max(3, Math.round((total / this.sourceMax()) * 100));
  }

  historyStatusLabel(outcome: WorkQueueHistoryEntry['outcome']): string {
    switch (outcome) {
      case 'completed':
        return 'Completed';
      case 'dismissed':
        return 'Dismissed';
      case 'resolved':
        return 'Auto-resolved';
      default:
        return 'Closed';
    }
  }

  historyStatusClass(item: WorkQueueHistoryEntry): string {
    switch (item.outcome) {
      case 'completed':
        return 'bg-emerald-50 text-emerald-700';
      case 'dismissed':
        return 'bg-slate-100 text-slate-600';
      case 'resolved':
        return 'bg-blue-50 text-blue-700';
      default:
        return 'bg-slate-100 text-slate-600';
    }
  }

  historyClosedLabel(item: WorkQueueHistoryEntry): string {
    return this.formatDateTime(item.closedAt);
  }

  historyTimingLabel(item: WorkQueueHistoryEntry): string {
    if (item.wasLate == null) return 'No due-time comparison';
    return item.wasLate ? 'Late' : 'On time';
  }

  historyTimingClass(item: WorkQueueHistoryEntry): string {
    if (item.wasLate == null) return 'text-slate-400';
    return item.wasLate ? 'text-rose-700' : 'text-emerald-700';
  }

  isAppointmentDisposition(item: WorkQueueItem): boolean {
    return (
      item.sourceType === 'appointment' &&
      item.kind === 'appointment_disposition'
    );
  }

  isOrderFulfillment(item: WorkQueueItem): boolean {
    return item.sourceType === 'order' && item.kind === 'order_fulfillment';
  }

  canAcknowledgeItem(item: WorkQueueItem): boolean {
    return new Set([
      'customer_approval',
      'parts_follow_up',
      'appointment_no_show',
      'appointment_preparation',
      'deposit_reminder',
      'quote_follow_up',
      'delivery_issue',
    ]).has(item.kind);
  }

  primaryActionLabel(item: WorkQueueItem): string {
    switch (item.kind) {
      case 'repair_assignment':
        return 'Assign repair';
      case 'customer_approval':
        return 'Follow up';
      case 'parts_follow_up':
        return 'Review repair';
      case 'documentation':
        return 'Complete docs';
      case 'pickup_reminder':
        return 'Open pickup';
      case 'appointment_required':
        return 'Schedule';
      case 'appointment_no_show':
        return 'Follow up';
      case 'appointment_disposition':
        return 'Close out';
      case 'appointment_assignment':
        return 'Assign';
      case 'appointment_preparation':
        return 'Prepare';
      case 'quote_request':
        return 'Review request';
      case 'manual_quote_review':
        return 'Review quote';
      case 'draft_quote':
        return 'Finish quote';
      case 'send_quote':
        return 'Send quote';
      case 'deposit_reminder':
        return 'Follow up';
      case 'accepted_quote':
        return 'Schedule quote';
      case 'quote_follow_up':
        return 'Follow up';
      case 'order_fulfillment':
        return 'Fulfill order';
      case 'payment_collection':
        return 'Collect payment';
      case 'delivery_issue':
        return 'Resolve delivery';
      case 'customer_reply':
        return 'Respond';
      case 'manual_task':
        return 'Complete';
      default:
        return item.route ? 'Open source' : 'Complete';
    }
  }

  primaryActionIcon(item: WorkQueueItem): LucideIconData {
    switch (item.kind) {
      case 'repair_assignment':
      case 'appointment_assignment':
        return this.icons.Users;
      case 'appointment_required':
      case 'accepted_quote':
      case 'appointment_disposition':
      case 'appointment_preparation':
        return this.icons.CalendarClock;
      case 'order_fulfillment':
        return this.icons.PackageCheck;
      case 'payment_collection':
        return this.icons.ClipboardCheck;
      case 'customer_reply':
      case 'customer_approval':
      case 'appointment_no_show':
      case 'deposit_reminder':
      case 'quote_follow_up':
        return this.icons.MessageSquare;
      case 'delivery_issue':
        return this.icons.MailWarning;
      case 'quote_request':
      case 'manual_quote_review':
      case 'draft_quote':
      case 'send_quote':
        return this.icons.FileText;
      case 'manual_task':
        return this.icons.Check;
      case 'parts_follow_up':
      case 'documentation':
      case 'pickup_reminder':
        return this.icons.Wrench;
      default:
        return item.route ? this.icons.ExternalLink : this.icons.Check;
    }
  }

  primaryActionClass(item: WorkQueueItem): string {
    if (this.isAppointmentDisposition(item)) {
      return 'bg-brand text-white hover:bg-brand-soft';
    }

    if (this.isOrderFulfillment(item)) {
      return 'bg-emerald-600 text-white hover:bg-emerald-700';
    }

    if (!item.automatic || !item.route) {
      return 'bg-emerald-600 text-white hover:bg-emerald-700';
    }

    return 'bg-slate-950 text-white hover:bg-slate-800';
  }

  async performPrimaryAction(item: WorkQueueItem): Promise<void> {
    if (this.isAppointmentDisposition(item)) {
      this.openAppointmentActionModal(item);
      return;
    }

    if (this.isOrderFulfillment(item)) {
      this.openOrderFulfillmentModal(item);
      return;
    }

    if (!item.automatic || !item.route) {
      this.openResolutionModal(item);
      return;
    }

    await this.openSource(item);
  }

  openAppointmentActionModal(item: WorkQueueItem): void {
    if (!this.isAppointmentDisposition(item)) return;

    this.appointmentActionItem.set(item);
    this.appointmentActionModalOpen.set(true);
  }

  closeAppointmentActionModal(): void {
    if (this.appointmentActionSaving()) return;

    this.appointmentActionModalOpen.set(false);
    this.appointmentActionItem.set(null);
  }

  async applyAppointmentDisposition(
    status: 'completed' | 'no_show' | 'canceled',
  ): Promise<void> {
    const item = this.appointmentActionItem();

    if (!item || this.appointmentActionSaving()) return;

    const repairId = this.appointmentRepairId(item);

    if (!repairId) {
      this.toast.error(
        'Appointment not updated',
        'The linked repair could not be identified.',
      );
      return;
    }

    this.appointmentActionSaving.set(true);
    this.workingItemId.set(item.id);

    try {
      if (status === 'canceled') {
        const canceled = await this.appointmentsStore.cancelAppointment(repairId);

        if (!canceled) {
          throw new Error(
            this.appointmentsStore.error() || 'Appointment could not be canceled.',
          );
        }
      } else {
        const updated = await this.appointmentsStore.updateAppointmentStatus(
          repairId,
          status,
        );

        if (!updated) {
          throw new Error(
            this.appointmentsStore.error() ||
              'Appointment status could not be updated.',
          );
        }
      }

      const successMessage =
        status === 'completed'
          ? 'The appointment was marked completed.'
          : status === 'no_show'
            ? 'The appointment was marked as a no-show.'
            : 'The appointment was canceled and the repair returned to intake.';

      this.toast.success('Appointment updated', successMessage);
      this.appointmentActionModalOpen.set(false);
      this.appointmentActionItem.set(null);
      await this.refresh();
    } catch (error) {
      console.error('Appointment disposition could not be saved.', error);
      this.toast.error(
        'Appointment not updated',
        this.appointmentsStore.error() || 'Please try again.',
      );
    } finally {
      this.appointmentActionSaving.set(false);
      this.workingItemId.set(null);
    }
  }

  openOrderFulfillmentModal(item: WorkQueueItem): void {
    if (!this.isOrderFulfillment(item)) return;

    this.orderActionItem.set(item);
    this.orderActionModalOpen.set(true);
  }

  closeOrderFulfillmentModal(): void {
    if (this.orderActionSaving()) return;

    this.orderActionModalOpen.set(false);
    this.orderActionItem.set(null);
  }

  async fulfillOrder(): Promise<void> {
    const item = this.orderActionItem();

    if (!item || this.orderActionSaving()) return;

    const orderId = item.sourceId?.trim();

    if (!orderId) {
      this.toast.error(
        'Order not fulfilled',
        'The linked order could not be identified.',
      );
      return;
    }

    this.orderActionSaving.set(true);
    this.workingItemId.set(item.id);

    try {
      await firstValueFrom(
        this.ordersService.patchOrder(orderId, {
          fulfillmentStatus: 'fulfilled',
        }),
      );

      this.toast.success(
        'Order fulfilled',
        `${this.orderNumber(item)} is now fulfilled.`,
      );

      this.orderActionModalOpen.set(false);
      this.orderActionItem.set(null);
      await this.refresh();
    } catch (error) {
      console.error('Order could not be fulfilled from the work queue.', error);
      this.toast.error(
        'Order not fulfilled',
        this.orderFulfillmentErrorMessage(error),
      );
    } finally {
      this.orderActionSaving.set(false);
      this.workingItemId.set(null);
    }
  }

  async dismissItem(item: WorkQueueItem): Promise<void> {
    await this.runItemAction(item, async () => {
      await firstValueFrom(
        this.workQueueService.dismiss(item.id, {
          resolutionNote: 'Dismissed from the work queue.',
        }),
      );
      this.toast.success('Item dismissed', item.title);
    });
  }

  async reopenItem(item: WorkQueueItem): Promise<void> {
    await this.runItemAction(item, async () => {
      await firstValueFrom(this.workQueueService.reopen(item.id));
      this.toast.success('Item reopened', item.title);
    });
  }

  toggleSnoozeMenu(item: WorkQueueItem): void {
    this.actionMenuItemId.set(null);
    this.snoozeMenuItemId.update((current) =>
      current === item.id ? null : item.id,
    );
  }

  toggleActionMenu(item: WorkQueueItem): void {
    this.snoozeMenuItemId.set(null);
    this.actionMenuItemId.update((current) =>
      current === item.id ? null : item.id,
    );
  }

  async snoozeForHours(item: WorkQueueItem, hours: number): Promise<void> {
    const until = new Date(Date.now() + hours * 60 * 60 * 1000);
    await this.snoozeUntil(item, until);
  }

  async snoozeUntilTomorrow(item: WorkQueueItem): Promise<void> {
    const until = new Date();
    until.setDate(until.getDate() + 1);
    until.setHours(9, 0, 0, 0);
    await this.snoozeUntil(item, until);
  }

  async snoozeUntilNextWeek(item: WorkQueueItem): Promise<void> {
    const until = new Date();
    until.setDate(until.getDate() + 7);
    until.setHours(9, 0, 0, 0);
    await this.snoozeUntil(item, until);
  }

  async openSource(item: Pick<WorkQueueItem, 'route'>): Promise<void> {
    if (!item.route) return;
    await this.router.navigateByUrl(item.route);
  }

  async openKnowledge(item: Pick<WorkQueueItem, 'id'>): Promise<void> {
    this.actionMenuItemId.set(null);
    await this.router.navigate(['/knowledge-base'], {
      queryParams: { workQueueItemId: item.id },
    });
  }

  itemIcon(item: Pick<WorkQueueItem, 'sourceType' | 'kind'>): LucideIconData {
    switch (item.sourceType) {
      case 'repair':
        return this.icons.Wrench;
      case 'quote':
        return this.icons.FileText;
      case 'order':
        return this.icons.PackageCheck;
      case 'appointment':
        return this.icons.CalendarClock;
      case 'communication':
        return item.kind === 'delivery_issue'
          ? this.icons.MailWarning
          : this.icons.MessageSquare;
      case 'manual':
      default:
        return this.icons.ClipboardCheck;
    }
  }

  sourceLabel(sourceType: WorkQueueSourceType): string {
    switch (sourceType) {
      case 'repair':
        return 'Repair';
      case 'quote':
        return 'Quote';
      case 'order':
        return 'Order';
      case 'appointment':
        return 'Appointment';
      case 'communication':
        return 'Communication';
      case 'manual':
        return 'Manual';
    }
  }

  priorityLabel(priority: WorkQueuePriority): string {
    return priority.charAt(0).toUpperCase() + priority.slice(1);
  }

  priorityBadgeClass(priority: WorkQueuePriority): string {
    switch (priority) {
      case 'urgent':
        return 'border-rose-200 bg-rose-50 text-rose-700';
      case 'high':
        return 'border-amber-200 bg-amber-50 text-amber-700';
      case 'normal':
        return 'border-sky-200 bg-sky-50 text-sky-700';
      case 'low':
      default:
        return 'border-slate-200 bg-slate-50 text-slate-600';
    }
  }

  sourceIconClass(item: Pick<WorkQueueItem, 'sourceType' | 'kind'>): string {
    switch (item.sourceType) {
      case 'repair':
        return 'bg-blue-50 text-blue-700';
      case 'quote':
        return 'bg-violet-50 text-violet-700';
      case 'order':
        return 'bg-amber-50 text-amber-700';
      case 'appointment':
        return 'bg-cyan-50 text-cyan-700';
      case 'communication':
        return item.kind === 'delivery_issue'
          ? 'bg-rose-50 text-rose-700'
          : 'bg-emerald-50 text-emerald-700';
      case 'manual':
      default:
        return 'bg-slate-100 text-slate-700';
    }
  }

  statusLabel(item: WorkQueueItem): string {
    switch (item.status) {
      case 'in_progress':
        return 'In progress';
      case 'snoozed':
        return 'Snoozed';
      case 'completed':
        return 'Completed';
      case 'dismissed':
        return 'Dismissed';
      case 'resolved':
        return 'Auto-resolved';
      case 'open':
      default:
        return 'Open';
    }
  }

  isClosed(item: WorkQueueItem): boolean {
    return ['completed', 'dismissed', 'resolved'].includes(item.status);
  }

  dueLabel(item: WorkQueueItem): string {
    if (this.isClosed(item)) {
      return item.resolvedAt ? `Closed ${this.formatDateTime(item.resolvedAt)}` : 'Closed';
    }
    if (item.status === 'snoozed' && item.snoozedUntil) {
      return `Snoozed until ${this.formatDateTime(item.snoozedUntil)}`;
    }

    if (!item.dueAt) return 'No due date';

    const date = new Date(item.dueAt);
    const diff = date.getTime() - Date.now();
    const hours = Math.round(Math.abs(diff) / 3_600_000);

    if (diff < 0) {
      if (hours < 1) return 'Overdue';
      if (hours < 24) return `${hours}h overdue`;
      return `${Math.round(hours / 24)}d overdue`;
    }

    if (hours < 1) return 'Due soon';
    if (hours < 24) return `Due in ${hours}h`;

    return this.formatDateTime(item.dueAt);
  }

  dueClass(item: WorkQueueItem): string {
    if (this.isClosed(item)) return 'text-slate-500';
    if (this.isOverdue(item)) return 'text-rose-700';
    if (item.dueAt && new Date(item.dueAt).getTime() - Date.now() < 86_400_000) {
      return 'text-amber-700';
    }
    return 'text-slate-500';
  }

  isOverdue(item: WorkQueueItem): boolean {
    return Boolean(
      item.dueAt &&
      ['open', 'in_progress'].includes(item.status) &&
      new Date(item.dueAt).getTime() < Date.now(),
    );
  }

  formatDateTime(value: string): string {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(value));
  }

  formatTimeOnly(value: string): string {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(value));
  }

  assigneeName(userId: string): string {
    return this.assignees().find((user) => user.id === userId)?.name ?? 'User';
  }

  trackItem(_index: number, item: WorkQueueItem): string {
    return item.id;
  }

  async loadMore(): Promise<void> {
    const cursor = this.nextCursor();
    if (!cursor || this.loadingMore()) return;

    this.loadingMore.set(true);

    try {
      const response = await firstValueFrom(
        this.workQueueService.list(this.buildListParams(cursor)),
      );

      const combined = [
        ...this.items(),
        ...(response.data ?? []),
      ];

      this.items.set(
        [...new Map(combined.map((item) => [item.id, item])).values()],
      );
      this.nextCursor.set(response.nextCursor ?? null);
    } catch (error) {
      console.error('More work queue items could not be loaded.', error);
      this.toast.error('More items not loaded', 'Please try again.');
    } finally {
      this.loadingMore.set(false);
    }
  }

  private buildListParams(cursor?: string | null): WorkQueueListParams {
    const view = this.activeView();
    const assignmentFilter = this.assignmentFilter();
    const priorityFilter = this.priorityFilter();
    const sourceFilter = this.sourceFilter();
    const dueFilter = this.dueFilter();

    return {
      limit: 100,
      cursor: cursor ?? undefined,
      status:
        view === 'snoozed'
          ? 'snoozed'
          : view === 'completed'
            ? 'closed'
            : 'active',
      assignedToUserId:
        view === 'mine'
          ? 'me'
          : assignmentFilter === 'all'
            ? undefined
            : assignmentFilter,
      priority: priorityFilter === 'all' ? undefined : priorityFilter,
      sourceType: sourceFilter === 'all' ? undefined : sourceFilter,
      due: dueFilter === 'all' ? undefined : dueFilter,
      q: this.searchQuery().trim() || undefined,
    };
  }

  private async loadReport(): Promise<void> {
    if (this.reportLoading()) return;

    this.reportLoading.set(true);
    this.reportError.set(null);

    try {
      const response = await firstValueFrom(
        this.workQueueService.getReport(this.reportRange()),
      );
      this.report.set(response.data);
    } catch (error) {
      console.error('Work queue report could not be loaded.', error);
      this.reportError.set('Performance reporting could not be loaded.');
    } finally {
      this.reportLoading.set(false);
    }
  }

  private async loadItems(): Promise<void> {
    this.error.set(null);

    const response = await firstValueFrom(
      this.workQueueService.list(this.buildListParams()),
    );

    this.items.set(response.data ?? []);
    this.nextCursor.set(response.nextCursor ?? null);
  }

  private async runItemAction(
    item: WorkQueueItem,
    action: () => Promise<void>,
  ): Promise<void> {
    if (this.workingItemId()) return;

    this.workingItemId.set(item.id);
    this.snoozeMenuItemId.set(null);
    this.actionMenuItemId.set(null);

    try {
      await action();
      await this.refresh();
    } catch (error) {
      console.error('Work queue action failed.', error);
      this.toast.error('Action failed', 'The work queue item could not be updated.');
    } finally {
      this.workingItemId.set(null);
    }
  }

  private async snoozeUntil(item: WorkQueueItem, until: Date): Promise<void> {
    await this.runItemAction(item, async () => {
      await firstValueFrom(
        this.workQueueService.snooze(item.id, until.toISOString()),
      );
      this.toast.success('Item snoozed', `Hidden until ${this.formatDateTime(until.toISOString())}.`);
    });
  }

  private appointmentRepairId(item: WorkQueueItem): string | null {
    const metadataRepairId = item.metadata?.['repairId'];

    if (
      typeof metadataRepairId === 'string' &&
      metadataRepairId.trim().length > 0
    ) {
      return metadataRepairId.trim();
    }

    const routeMatch = item.route?.match(/\/repairs\/detail\/([^/?#]+)/);
    if (!routeMatch?.[1]) return null;

    try {
      return decodeURIComponent(routeMatch[1]);
    } catch {
      return routeMatch[1];
    }
  }

  orderNumber(item: WorkQueueItem): string {
    const metadataOrderNumber = item.metadata?.['orderNumber'];

    if (
      typeof metadataOrderNumber === 'string' &&
      metadataOrderNumber.trim().length > 0
    ) {
      return metadataOrderNumber.trim();
    }

    return 'This order';
  }

  private orderFulfillmentErrorMessage(error: unknown): string {
    const payload =
      typeof error === 'object' && error !== null && 'error' in error
        ? (error as { error?: unknown }).error
        : null;

    const code =
      typeof payload === 'string'
        ? payload
        : typeof payload === 'object' &&
            payload !== null &&
            'error' in payload &&
            typeof (payload as { error?: unknown }).error === 'string'
          ? (payload as { error: string }).error
          : null;

    switch (code) {
      case 'insufficient_inventory':
      case 'insufficient_reserved_inventory':
        return 'Inventory is not available yet. Receive the purchase order or correct the reserved quantity before fulfilling this order.';
      case 'must_be_paid_to_fulfill':
        return 'The order must be paid in full before it can be fulfilled.';
      case 'customer_required':
        return 'A customer must be attached before this order can be fulfilled.';
      case 'items_required':
        return 'The order needs at least one item before it can be fulfilled.';
      case 'order_voided':
        return 'A voided order cannot be fulfilled.';
      default:
        return 'The order could not be fulfilled. Open the source record for more details.';
    }
  }

  private emptyTaskDraft(): TaskDraft {
    return {
      title: '',
      description: '',
      category: 'Manual task',
      priority: 'normal',
      assignedToUserId: '',
      dueAt: '',
    };
  }

  private toDateTimeLocal(value: string | null): string {
    if (!value) return '';
    const date = new Date(value);
    const offset = date.getTimezoneOffset() * 60_000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
  }
}
