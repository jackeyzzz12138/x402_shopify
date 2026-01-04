import { Injectable, LoggerService as NestLoggerService } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class LoggerService implements NestLoggerService {
  private logLevel: string;

  constructor(private configService: ConfigService) {
    this.logLevel = this.configService.get<string>('LOG_LEVEL') || 'info';
  }

  log(message: any, context?: string) {
    this.printLog('INFO', message, context);
  }

  error(message: any, trace?: string, context?: string) {
    this.printLog('ERROR', message, context, trace);
  }

  warn(message: any, context?: string) {
    this.printLog('WARN', message, context);
  }

  debug(message: any, context?: string) {
    if (this.logLevel === 'debug') {
      this.printLog('DEBUG', message, context);
    }
  }

  verbose(message: any, context?: string) {
    if (this.logLevel === 'verbose' || this.logLevel === 'debug') {
      this.printLog('VERBOSE', message, context);
    }
  }

  private printLog(level: string, message: any, context?: string, trace?: string) {
    const timestamp = new Date().toISOString();
    const contextStr = context ? `[${context}]` : '';
    const msg = typeof message === 'object' ? JSON.stringify(message) : message;
    
    console.log(`[${timestamp}] [${level}] ${contextStr} ${msg}`);
    if (trace) {
      console.log(trace);
    }
  }
}
