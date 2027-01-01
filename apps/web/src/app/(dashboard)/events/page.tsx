'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { eventsApi } from '@/lib/api';
import { endpointsApi } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { formatRelativeTime, cn } from '@/lib/utils';
import { Search, Filter, Loader2, ChevronLeft, ChevronRight, RefreshCw, Eye } from 'lucide-react';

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
  endpoint: { id: string; name: string; slug: string };
  attempts: { number: number; status: string; statusCode: number | null }[];
}

interface Endpoint {
  id: string;
  name: string;
  slug: string;
}

function EventsList() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const [events, setEvents] = useState<Event[]>([]);
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [filters, setFilters] = useState({
    endpointId: searchParams.get('endpointId') || '',
    status: searchParams.get('status') || '',
    search: '',
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [eventsRes, endpointsRes] = await Promise.all([
        eventsApi.list({
          endpointId: filters.endpointId || undefined,
          status: filters.status || undefined,
          page: meta.page,
          limit: meta.limit,
        }),
        endpointsApi.list(),
      ]);
      setEvents(eventsRes.data);
      setMeta(eventsRes.meta);
      setEndpoints(endpointsRes.data);
    } catch (error) {
      toast({ title: 'Failed to load events', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [filters.endpointId, filters.status, meta.page]);

  const handlePageChange = (page: number) => {
    if (page < 1 || page > meta.totalPages) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set('page', String(page));
    router.push(`/dashboard/events?${params.toString()}`);
  };

  const handleFilterChange = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    params.set('page', '1');
    router.push(`/dashboard/events?${params.toString()}`);
  };

  const handleReplay = async (id: string) => {
    try {
      await eventsApi.replay(id);
      toast({ title: 'Event replayed', variant: 'success' });
      fetchData();
    } catch (error) {
      toast({ title: 'Failed to replay event', variant: 'destructive' });
    }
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

  if (loading && events.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Events</h1>
            <p className="text-muted-foreground">Monitor and debug your webhook events</p>
          </div>
        </div>
        <Card>
          <CardContent className="pt-6">
            <div className="animate-pulse space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-12 bg-muted rounded" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Events</h1>
          <p className="text-muted-foreground">Monitor and debug your webhook events</p>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search events..."
                value={filters.search}
                onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
                className="pl-10"
              />
            </div>
            <Select
              value={filters.endpointId}
              onChange={(e) => handleFilterChange('endpointId', e.target.value)}
              options={[{ value: '', label: 'All Endpoints' }, ...endpoints.map((e) => ({ value: e.id, label: e.name }))]}
              className="w-full sm:w-48"
            />
            <Select
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'PENDING', label: 'Pending' },
                { value: 'DELIVERED', label: 'Delivered' },
                { value: 'RETRYING', label: 'Retrying' },
                { value: 'DEAD', label: 'Dead' },
              ]}
              className="w-full sm:w-40"
            />
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Event ID</TableHead>
                <TableHead>Endpoint</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Attempts</TableHead>
                <TableHead>Received</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                    No events found
                  </TableCell>
                </TableRow>
              ) : (
                events.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell>
                      <code className="text-sm font-mono">{event.id.slice(0, 12)}...</code>
                    </TableCell>
                    <TableCell>
                      <Link href={`/dashboard/endpoints/${event.endpoint.id}`} className="text-primary hover:underline">
                        {event.endpoint.name}
                      </Link>
                    </TableCell>
                    <TableCell>{getStatusBadge(event.status)}</TableCell>
                    <TableCell>
                      <span className="text-sm">{event.attemptCount} / 6</span>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm">{formatRelativeTime(event.receivedAt)}</span>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/dashboard/events/${event.id}`}>
                          <Button variant="ghost" size="sm">
                            <Eye className="h-4 w-4" />
                          </Button>
                        </Link>
                        {(event.status === 'DEAD' || event.status === 'RETRYING') && (
                          <Button variant="outline" size="sm" onClick={() => handleReplay(event.id)}>
                            <RefreshCw className="h-3 w-3 mr-1" />
                            Replay
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {meta.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6">
              <Button variant="outline" size="sm" onClick={() => handlePageChange(meta.page - 1)} disabled={meta.page === 1}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {meta.page} of {meta.totalPages} ({meta.total} total)
              </span>
              <Button variant="outline" size="sm" onClick={() => handlePageChange(meta.page + 1)} disabled={meta.page === meta.totalPages}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function EventsPage() {
  return (
    <Suspense fallback={
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Events</h1>
            <p className="text-muted-foreground">Monitor and debug your webhook events</p>
          </div>
        </div>
        <Card>
          <CardContent className="pt-6">
            <div className="animate-pulse space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-12 bg-muted rounded" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    }>
      <EventsList />
    </Suspense>
  );
}