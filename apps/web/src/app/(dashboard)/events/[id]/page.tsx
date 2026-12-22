'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { eventsApi } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { Dialog, DialogTrigger } from '@/components/ui/Dialog';
import { formatRelativeTime, cn, truncate } from '@/lib/utils';
import { Copy, Loader2, RefreshCw, ExternalLink, ChevronDown, ChevronUp, Code, FileJson, AlertTriangle, Sparkles } from 'lucide-react';
import { copyToClipboard } from '@/lib/utils';

interface Event {
  id: string;
  endpointId: string;
  headers: Record<string, string>;
  body: string;
  idempotencyKey: string | null;
  status: 'PENDING' | 'DELIVERED' | 'RETRYING' | 'DEAD';
  attemptCount: number;
  nextRetryAt: string | null;
  receivedAt: string;
  endpoint: { id: string; name: string; slug: string; destinationUrl: string; verifySignature: boolean };
  attempts: Attempt[];
}

interface Attempt {
  id: string;
  eventId: string;
  number: number;
  status: 'SUCCESS' | 'FAILED' | 'TIMEOUT';
  statusCode: number | null;
  responseSnippet: string | null;
  error: string | null;
  durationMs: number;
  createdAt: string;
}

export default function EventDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [replaying, setReplaying] = useState(false);
  const [expandedAttempt, setExpandedAttempt] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState<string | null>(null);

  const fetchEvent = async () => {
    try {
      const res = await eventsApi.get(params.id as string);
      setEvent(res.event);
    } catch (error) {
      toast({ title: 'Failed to load event', variant: 'destructive' });
      router.push('/dashboard/events');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvent();
  }, [params.id]);

  const handleReplay = async () => {
    if (!event) return;
    setReplaying(true);
    try {
      await eventsApi.replay(event.id);
      toast({ title: 'Event replayed', variant: 'success' });
      fetchEvent();
    } catch (error) {
      toast({ title: 'Failed to replay', variant: 'destructive' });
    } finally {
      setReplaying(false);
    }
  };

  const handleCopy = async (text: string, key: string) => {
    await copyToClipboard(text);
    setCopySuccess(key);
    setTimeout(() => setCopySuccess(null), 2000);
  };

  const getStatusBadge = (status: Event['status']) => {
    const variants: Record<Event['status'], 'success' | 'warning' | 'destructive' | 'default'> = {
      DELIVERED: 'success',
      PENDING: 'warning',
      RETRYING: 'default',
      DEAD: 'destructive',
    };
    return <Badge variant={variants[status]}>{status}</Badge>;
  };

  const getAttemptStatusBadge = (status: Attempt['status']) => {
    const variants: Record<Attempt['status'], 'success' | 'destructive' | 'warning'> = {
      SUCCESS: 'success',
      FAILED: 'destructive',
      TIMEOUT: 'warning',
    };
    return <Badge variant={variants[status]}>{status}</Badge>;
  };

  const formatJson = (str: string) => {
    try {
      return JSON.stringify(JSON.parse(str), null, 2);
    } catch {
      return str;
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="animate-pulse h-8 bg-muted rounded w-1/4" />
        <Card><CardContent className="pt-6 h-64 bg-muted/50" /></Card>
      </div>
    );
  }

  if (!event) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link href="/dashboard/events" className="text-sm text-muted-foreground hover:underline mb-2 inline-block">
            ← Back to Events
          </Link>
          <h1 className="text-3xl font-bold">Event Details</h1>
          <p className="text-muted-foreground">Received {formatRelativeTime(event.receivedAt)}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={`/dashboard/endpoints/${event.endpoint.id}`}>
            <Button variant="outline">
              <ExternalLink className="h-4 w-4 mr-2" />
              View Endpoint
            </Button>
          </Link>
          {(event.status === 'DEAD' || event.status === 'RETRYING') && (
            <Button onClick={handleReplay} loading={replaying}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Replay Event
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Tabs defaultValue="payload" className="w-full">
            <TabsList>
              <TabsTrigger value="payload">Payload</TabsTrigger>
              <TabsTrigger value="attempts">Attempts ({event.attempts.length})</TabsTrigger>
              <TabsTrigger value="headers">Headers</TabsTrigger>
            </TabsList>

            <TabsContent value="payload" className="space-y-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Request Body</CardTitle>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => handleCopy(formatJson(event.body), 'body')}>
                      {copySuccess === 'body' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <pre className="bg-muted p-4 rounded-lg overflow-auto max-h-96 text-sm font-mono whitespace-pre-wrap">
                    {formatJson(event.body)}
                  </pre>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="attempts" className="space-y-4">
              {event.attempts.length === 0 ? (
                <Card>
                  <CardContent className="pt-6 pb-12 text-center">
                    <p className="text-muted-foreground">No delivery attempts yet</p>
                  </CardContent>
                </Card>
              ) : (
                event.attempts.map((attempt) => (
                  <Card key={attempt.id}>
                    <CardContent className="pt-4">
                      <div className="flex items-start justify-between gap-4 mb-4">
                        <div className="flex items-center gap-3">
                          <div className={cn('h-2 w-2 rounded-full', attempt.status === 'SUCCESS' && 'bg-green-500', attempt.status === 'FAILED' && 'bg-red-500', attempt.status === 'TIMEOUT' && 'bg-yellow-500')} />
                          <div>
                            <p className="font-medium">Attempt #{attempt.number}</p>
                            <p className="text-sm text-muted-foreground">{formatRelativeTime(attempt.createdAt)} • {attempt.durationMs}ms</p>
                          </div>
                          <Badge variant={attempt.status === 'SUCCESS' ? 'success' : attempt.status === 'FAILED' ? 'destructive' : 'warning'}>
                            {attempt.status}
                          </Badge>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setExpandedAttempt(expandedAttempt === attempt.id ? null : attempt.id)}
                        >
                          {expandedAttempt === attempt.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </Button>
                      </div>

                      {expandedAttempt === attempt.id && (
                        <div className="space-y-4 border-t pt-4">
                          <div className="grid gap-4 md:grid-cols-3">
                            <div>
                              <p className="text-sm text-muted-foreground">Status Code</p>
                              <p className="font-mono">{attempt.statusCode || 'N/A'}</p>
                            </div>
                            <div>
                              <p className="text-sm text-muted-foreground">Duration</p>
                              <p className="font-mono">{attempt.durationMs}ms</p>
                            </div>
                            <div>
                              <p className="text-sm text-muted-foreground">Error</p>
                              <p className="font-mono text-destructive">{attempt.error || 'None'}</p>
                            </div>
                          </div>

                          {attempt.responseSnippet && (
                            <div>
                              <p className="text-sm text-muted-foreground mb-2">Response</p>
                              <pre className="bg-muted p-3 rounded text-sm font-mono overflow-auto max-h-40">
                                {attempt.responseSnippet}
                              </pre>
                            </div>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </TabsContent>

            <TabsContent value="headers" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Request Headers</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4">
                    {Object.entries(event.headers).map(([key, value]) => (
                      <div key={key} className="flex items-center justify-between py-2 border-b last:border-0">
                        <div className="flex items-center gap-2">
                          <code className="text-sm font-medium">{key}</code>
                          <Button variant="ghost" size="sm" onClick={() => handleCopy(value, `header-${key}`)}>
                            {copySuccess === `header-${key}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-3 w-3" />}
                          </Button>
                        </div>
                        <code className="text-sm text-muted-foreground truncate max-w-[300px]">{value}</code>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {event.idempotencyKey && (
                <Card>
                  <CardHeader>
                    <CardTitle>Idempotency Key</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-2">
                      <code className="text-sm bg-muted px-2 py-1 rounded font-mono">{event.idempotencyKey}</code>
                      <Button variant="ghost" size="sm" onClick={() => handleCopy(event.idempotencyKey!, 'idempotency')}>
                        {copySuccess === 'idempotency' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-3 w-3" />}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          </Tabs>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Event Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground">Event ID</p>
                <div className="flex items-center gap-2 mt-1">
                  <code className="text-sm font-mono flex-1">{event.id}</code>
                  <Button variant="ghost" size="sm" onClick={() => handleCopy(event.id, 'event-id')}>
                    {copySuccess === 'event-id' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-3 w-3" />}
                  </Button>
                </div>
              </div>

              <div>
                <p className="text-sm text-muted-foreground">Endpoint</p>
                <Link href={`/dashboard/endpoints/${event.endpoint.id}`} className="text-primary hover:underline mt-1 inline-block">
                  {event.endpoint.name}
                </Link>
              </div>

              <div className="grid gap-2">
                <div>
                  <p className="text-sm text-muted-foreground">Status</p>
                  <div className="mt-1">{getStatusBadge(event.status)}</div>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Attempts</p>
                  <p className="mt-1">{event.attemptCount} / 6</p>
                </div>
                {event.nextRetryAt && (
                  <div>
                    <p className="text-sm text-muted-foreground">Next Retry</p>
                    <p className="mt-1">{formatRelativeTime(event.nextRetryAt)}</p>
                  </div>
                )}
                <div>
                  <p className="text-sm text-muted-foreground">Received</p>
                  <p className="mt-1">{formatRelativeTime(event.receivedAt)}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Test with cURL</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="bg-muted p-3 rounded text-xs overflow-auto max-h-40">
{`curl -X POST ${window.location.origin}/in/${event.endpoint.slug} \\
  -H "Content-Type: application/json" \\
  -d '${truncate(event.body.replace(/'/g, "\\'"), 200)}'`}
              </pre>
              <Button variant="outline" className="w-full mt-2" onClick={() => handleCopy(`curl -X POST ${window.location.origin}/in/${event.endpoint.slug} -H "Content-Type: application/json" -d '${event.body.replace(/'/g, "\\'")}'`, 'curl')}>
                {copySuccess === 'curl' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4 mr-2" />}
                Copy cURL
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}