/**
 * Mutual-consent relay REST API (Slice 7, spec § Mutual-consent relay
 * (modify / migrate), § API for web app).
 *
 * Authenticated, party-scoped routes:
 *   POST /subscriptions/:stateCategory/proposals   — initiate a modify/migrate
 *   POST /proposals/:id/broadcast                   — the counterparty relays a client-signed tx
 *   POST /proposals/:id/revoke                      — the initiator revokes
 *   GET  /proposals/:id                             — read a proposal
 *   GET  /subscriptions/:stateCategory/proposals    — list a sub's proposals
 *
 * There is no `prepare` route: the **app** builds and signs the mutual tx (both
 * parties' presence inputs) and the relay only verifies + broadcasts the signed
 * hex. The server never returns an unsigned tx to a client.
 *
 * A non-party caller gets a 404 (never a 403 that leaks existence); an
 * unauthenticated caller gets a 401 from the guard.
 */
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, type AuthedRequest } from '../auth/auth.guard.js';
import { SubscriptionRepository } from '../subscription/subscription.repository.js';
import type { ProposalKind, ProposedTerms } from '../db/mutual-consent-proposal.entity.js';
import {
  MutualConsentService,
  type BroadcastResult,
  type ProposalView,
} from './mutual-consent.service.js';

/** The body of a `propose` request. */
interface ProposeBody {
  kind?: string;
  terms?: ProposedTerms;
}

/** The body of a `broadcast` request (the client-signed tx). */
interface BroadcastBody {
  /** The fully-signed tx hex the client built and signed. */
  signedHex?: string;
}

@Controller()
@UseGuards(AuthGuard)
export class RelayController {
  constructor(
    private readonly relay: MutualConsentService,
    private readonly subscriptions: SubscriptionRepository,
    private readonly guard: AuthGuard,
  ) {}

  /** Initiate a `modify`/`migrate` proposal for a sub the caller is a party to. */
  @Post('subscriptions/:stateCategory/proposals')
  async propose(
    @Req() request: AuthedRequest,
    @Param('stateCategory') stateCategory: string,
    @Body() body: ProposeBody,
  ): Promise<ProposalView> {
    const pkh = this.guard.caller(request);
    const sub = await this.subscriptions.findByIdForParty(stateCategory, pkh);
    if (sub === null) throw new NotFoundException('subscription not found');

    const kind = parseKind(body?.kind);
    const terms = parseTerms(body?.terms);
    return this.relay.propose({
      subscription: sub,
      callerPkh: pkh,
      kind,
      terms,
      now: Math.floor(Date.now() / 1000),
    });
  }

  /**
   * The counterparty broadcasts a client-signed tx. The relay verifies it (spends
   * the current state outpoint, carries both presence inputs) before relaying.
   */
  @Post('proposals/:id/broadcast')
  async broadcast(
    @Req() request: AuthedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: BroadcastBody,
  ): Promise<BroadcastResult> {
    const pkh = this.guard.caller(request);
    await this.assertCounterparty(id, pkh);

    if (typeof body?.signedHex !== 'string' || !/^[0-9a-f]+$/i.test(body.signedHex)) {
      throw new BadRequestException('signedHex must be hex');
    }

    return this.relay.broadcast({
      proposalId: id,
      callerPkh: pkh,
      signedHex: body.signedHex.toLowerCase(),
      now: Math.floor(Date.now() / 1000),
    });
  }

  /**
   * Party + role scope for the counterparty-only routes. A non-party or a
   * non-counterparty party gets the same 404 as a missing proposal (no role leak).
   */
  private async assertCounterparty(id: number, pkh: string): Promise<void> {
    const proposal = await this.relay.view(id);
    if (proposal === null) throw new NotFoundException('proposal not found');
    const sub = await this.subscriptions.findByIdForParty(proposal.subscriptionId, pkh);
    if (sub === null) throw new NotFoundException('proposal not found');
    if (normalizePkh(pkh) !== normalizePkh(proposal.counterpartyPkh)) {
      throw new NotFoundException('proposal not found');
    }
  }

  /** The initiator revokes a pending proposal before the counterparty signs. */
  @Post('proposals/:id/revoke')
  async revoke(
    @Req() request: AuthedRequest,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<ProposalView> {
    const pkh = this.guard.caller(request);
    const proposal = await this.relay.view(id);
    if (proposal === null) throw new NotFoundException('proposal not found');
    const sub = await this.subscriptions.findByIdForParty(proposal.subscriptionId, pkh);
    if (sub === null) throw new NotFoundException('proposal not found');
    // Only the initiator may revoke; a non-initiator party gets 404 (no role leak).
    if (normalizePkh(pkh) !== normalizePkh(proposal.initiatorPkh)) {
      throw new NotFoundException('proposal not found');
    }
    return this.relay.revoke(id, pkh, Math.floor(Date.now() / 1000));
  }

  /** Read a proposal (party-scoped). */
  @Get('proposals/:id')
  async detail(
    @Req() request: AuthedRequest,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<ProposalView> {
    const pkh = this.guard.caller(request);
    const proposal = await this.relay.view(id);
    if (proposal === null) throw new NotFoundException('proposal not found');
    const sub = await this.subscriptions.findByIdForParty(proposal.subscriptionId, pkh);
    if (sub === null) throw new NotFoundException('proposal not found');
    return proposal;
  }

  /** List a subscription's proposals (party-scoped). */
  @Get('subscriptions/:stateCategory/proposals')
  async list(
    @Req() request: AuthedRequest,
    @Param('stateCategory') stateCategory: string,
  ): Promise<ProposalView[]> {
    const pkh = this.guard.caller(request);
    const sub = await this.subscriptions.findByIdForParty(stateCategory, pkh);
    if (sub === null) throw new NotFoundException('subscription not found');
    return this.relay.listForSubscription(stateCategory);
  }

}

/** Canonical pkh form (lowercase hex). */
function normalizePkh(pkh: string): string {
  return pkh.toLowerCase();
}

function parseKind(value: unknown): ProposalKind {
  if (value === 'modify' || value === 'migrate') return value;
  throw new BadRequestException('kind must be "modify" or "migrate"');
}

function parseTerms(value: unknown): ProposedTerms {
  if (value === null || typeof value !== 'object') {
    throw new BadRequestException('terms is required');
  }
  return value as ProposedTerms;
}
