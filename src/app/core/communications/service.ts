import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { AppConfigService } from '../app-config/app-config.service';
import {
  CommunicationConversationListParams,
  CommunicationConversationListResponse,
  CommunicationConversationResponse,
  CustomerCommunicationSummaryResponse,
  CommunicationMessageCreate,
  CommunicationMessageResponse,
  CommunicationAttachmentUploadInit,
  CommunicationAttachmentResponse,
  CommunicationQuickRepliesResponse,
  CommunicationQuickReplyResponse,
  CommunicationQuickReplyCreate,
  CommunicationQuickReplyUpdate,
  CommunicationConversationWorkflowUpdate,
  CommunicationAiAssistResponse,
  CommunicationQuoteOptionsResponse,
  CommunicationCreateQuoteResponse,
} from './model';

@Injectable({ providedIn: 'root' })
export class CommunicationService {
  private readonly appConfig = inject(AppConfigService);
  private readonly http = inject(HttpClient);

  private get baseUrl(): string {
    return `${this.appConfig.config.apiBase}/communications`;
  }

  listQuickReplies(): Observable<CommunicationQuickRepliesResponse> {
    return this.http.get<CommunicationQuickRepliesResponse>(`${this.baseUrl}/quick-replies`);
  }

  createQuickReply(payload: CommunicationQuickReplyCreate): Observable<CommunicationQuickReplyResponse> {
    return this.http.post<CommunicationQuickReplyResponse>(`${this.baseUrl}/quick-replies`, payload);
  }

  updateQuickReply(id: string, payload: CommunicationQuickReplyUpdate): Observable<CommunicationQuickReplyResponse> {
    return this.http.patch<CommunicationQuickReplyResponse>(
      `${this.baseUrl}/quick-replies/${encodeURIComponent(id)}`,
      payload,
    );
  }

  deleteQuickReply(id: string): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(`${this.baseUrl}/quick-replies/${encodeURIComponent(id)}`);
  }

  reorderQuickReplies(ids: string[]): Observable<CommunicationQuickRepliesResponse> {
    return this.http.post<CommunicationQuickRepliesResponse>(`${this.baseUrl}/quick-replies/reorder`, { ids });
  }

  listConversations(
    params: CommunicationConversationListParams = {},
  ): Observable<CommunicationConversationListResponse> {
    let httpParams = new HttpParams();

    if (params.limit !== undefined) httpParams = httpParams.set('limit', String(params.limit));
    if (params.cursor) httpParams = httpParams.set('cursor', params.cursor);
    if (params.q) httpParams = httpParams.set('q', params.q);
    if (params.status) httpParams = httpParams.set('status', params.status);
    if (params.assignment) httpParams = httpParams.set('assignment', params.assignment);
    if (params.snoozed) httpParams = httpParams.set('snoozed', params.snoozed);

    return this.http.get<CommunicationConversationListResponse>(
      `${this.baseUrl}/conversations`,
      { params: httpParams },
    );
  }

  getConversation(id: string): Observable<CommunicationConversationResponse> {
    return this.http.get<CommunicationConversationResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}`,
    );
  }

  updateConversationWorkflow(id: string, payload: CommunicationConversationWorkflowUpdate): Observable<CommunicationConversationResponse> {
    return this.http.patch<CommunicationConversationResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/workflow`,
      payload,
    );
  }

  getAiAssist(id: string, action: 'summary' | 'suggest_reply' | 'classify' | 'knowledge' | 'all' = 'all'): Observable<CommunicationAiAssistResponse> {
    return this.http.post<CommunicationAiAssistResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/ai-assist`,
      { action },
    );
  }

  getConversationQuoteOptions(id: string): Observable<CommunicationQuoteOptionsResponse> {
    return this.http.get<CommunicationQuoteOptionsResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/quote-options`,
    );
  }

  createConversationQuote(id: string, payload: { templateId: string; serviceMode: 'in_shop' | 'on_site' }): Observable<CommunicationCreateQuoteResponse> {
    return this.http.post<CommunicationCreateQuoteResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/create-quote`,
      payload,
    );
  }

  getCustomerSummary(customerId: string): Observable<CustomerCommunicationSummaryResponse> {
    return this.http.get<CustomerCommunicationSummaryResponse>(
      `${this.baseUrl}/customers/${encodeURIComponent(customerId)}/summary`,
    );
  }

  ensureQuoteConversation(quoteId: string): Observable<CommunicationConversationResponse> {
    return this.http.post<CommunicationConversationResponse>(
      `${this.baseUrl}/conversations/quote/${encodeURIComponent(quoteId)}`,
      {},
    );
  }

  ensureRepairConversation(repairId: string): Observable<CommunicationConversationResponse> {
    return this.http.post<CommunicationConversationResponse>(
      `${this.baseUrl}/conversations/repair/${encodeURIComponent(repairId)}`,
      {},
    );
  }

  ensureCustomerConversation(customerId: string): Observable<CommunicationConversationResponse> {
    return this.http.post<CommunicationConversationResponse>(
      `${this.baseUrl}/conversations/customer/${encodeURIComponent(customerId)}`,
      {},
    );
  }

  ensureCrmContactConversation(contactId: string): Observable<CommunicationConversationResponse> {
    return this.http.post<CommunicationConversationResponse>(
      `${this.baseUrl}/conversations/crm-contact/${encodeURIComponent(contactId)}`,
      {},
    );
  }

  addInternalNote(
    id: string,
    body: string,
  ): Observable<CommunicationConversationResponse> {
    return this.http.post<CommunicationConversationResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/notes`,
      { body },
    );
  }

  markConversationRead(id: string): Observable<CommunicationConversationResponse> {
    return this.http.post<CommunicationConversationResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/read`,
      {},
    );
  }

  archiveConversation(id: string): Observable<CommunicationConversationResponse> {
    return this.http.post<CommunicationConversationResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/archive`,
      {},
    );
  }

  reopenConversation(id: string): Observable<CommunicationConversationResponse> {
    return this.http.post<CommunicationConversationResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/reopen`,
      {},
    );
  }

  deleteConversation(id: string): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}`,
    );
  }

  sendAppMessage(id: string, body: string): Observable<CommunicationMessageResponse> {
    return this.http.post<CommunicationMessageResponse>(`${this.baseUrl}/conversations/${encodeURIComponent(id)}/messages/app`, {body});
  }

  sendEmailMessage(
    id: string,
    payload: CommunicationMessageCreate,
  ): Observable<CommunicationMessageResponse> {
    return this.http.post<CommunicationMessageResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/messages/email`,
      payload,
    );
  }

  sendSmsMessage(
    id: string,
    payload: CommunicationMessageCreate,
  ): Observable<CommunicationMessageResponse> {
    return this.http.post<CommunicationMessageResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/messages/sms`,
      payload,
    );
  }

  sendRepairMessage(
    id: string,
    payload: { body: string; visibility?: 'customer_shop' | 'customer_contractor' | 'contractor_shop' },
  ): Observable<CommunicationMessageResponse> {
    return this.http.post<CommunicationMessageResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/messages/repair`,
      payload,
    );
  }

  initAttachment(
    id: string,
    payload: { filename: string; mimeType: string; sizeBytes: number },
  ): Observable<CommunicationAttachmentUploadInit> {
    return this.http.post<CommunicationAttachmentUploadInit>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/attachments/init`,
      payload,
    );
  }

  completeAttachment(
    id: string,
    payload: { filename: string; mimeType: string; sizeBytes: number; storageKey: string },
  ): Observable<CommunicationAttachmentResponse> {
    return this.http.post<CommunicationAttachmentResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/attachments/complete`,
      payload,
    );
  }

  setWebChatTyping(id: string, typing: boolean): Observable<{ ok: boolean }> {
    return this.http.post<{ ok: boolean }>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/web-chat/typing`,
      { typing },
    );
  }

  sendWebChatMessage(
    id: string,
    payload: CommunicationMessageCreate,
  ): Observable<CommunicationMessageResponse> {
    return this.http.post<CommunicationMessageResponse>(
      `${this.baseUrl}/conversations/${encodeURIComponent(id)}/messages/web-chat`,
      payload,
    );
  }
}
