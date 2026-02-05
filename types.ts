
export interface EmailMessage {
  id: string;
  from: string;
  subject: string;
  body: string;
  timestamp: Date;
  isRead: boolean;
  aiSummary?: string;
  aiReply?: string;
}

export interface Mailbox {
  address: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface UserDomain {
  id: string;
  name: string;
  workerUrl: string;
  isActive: boolean;
}

export enum AppStatus {
  IDLE = 'IDLE',
  GENERATING = 'GENERATING',
  RECEIVING = 'RECEIVING',
  ERROR = 'ERROR'
}
