'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { endpointsApi } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/Table';
import { Dialog, DialogTrigger } from '@/components/ui/Dialog';
import { Plus, Copy, Edit, Trash2, Eye, ExternalLink, Loader2 } from 'lucide-react';
import { formatRelativeTime, copyToClipboard, cn } from '@/lib/utils';

interface Endpoint {
  id: string;
  name: string;
  slug: string;
  destinationUrl: string;
  verifySignature: boolean;
  paused: boolean;
  rateLimit: number;
  rateLimitWindowMs: number;
  createdAt: string;
}

export default function EndpointsPage() {
  const { toast } = useToast();
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState<string | null>(null);

  const fetchEndpoints = async () => {
    try {
      const res = await endpointsApi.list();
      setEndpoints(res.data);
    } catch (error) {
      toast({ title: 'Failed to load endpoints', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEndpoints();
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this endpoint?')) return;
    setDeletingId(id);
    try {
      await endpointsApi.delete(id);
      toast({ title: 'Endpoint deleted', variant: 'success' });
      fetchEndpoints();
    } catch (error) {
      toast({ title: 'Failed to delete endpoint', variant: 'destructive' });
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopy = async (slug: string) => {
    const url = `${window.location.origin}/in/${slug}`;
    await copyToClipboard(url);
    setCopySuccess(slug);
    setTimeout(() => setCopySuccess(null), 2000);
  };

  const ingestUrl = (slug: string) => `${window.location.origin}/in/${slug}`;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Endpoints</h1>
            <p className="text-muted-foreground">Manage your webhook endpoints</p>
          </div>
        </div>
        <Card>
          <CardContent className="pt-6">
            <div className="animate-pulse space-y-4">
              {[1, 2, 3].map((i) => (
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
          <h1 className="text-3xl font-bold">Endpoints</h1>
          <p className="text-muted-foreground">Manage your webhook endpoints</p>
        </div>
        <Link href="/dashboard/endpoints/new">
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            New Endpoint
          </Button>
        </Link>
      </div>

      {endpoints.length === 0 ? (
        <Card>
          <CardContent className="pt-6 pb-12 text-center">
            <div className="mx-auto h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
              <Plus className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-semibold mb-2">No endpoints yet</h3>
            <p className="text-muted-foreground mb-4">Create your first endpoint to start receiving webhooks</p>
            <Link href="/dashboard/endpoints/new">
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Create Endpoint
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Ingest URL</TableHead>
                  <TableHead>Destination</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {endpoints.map((endpoint) => (
                  <TableRow key={endpoint.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{endpoint.name}</p>
                        <p className="text-xs text-muted-foreground">Created {formatRelativeTime(endpoint.createdAt)}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <code className="text-sm bg-muted px-2 py-1 rounded font-mono truncate max-w-[200px]">
                          {ingestUrl(endpoint.slug)}
                        </code>
                        <Button variant="ghost" size="sm" onClick={() => handleCopy(endpoint.slug)}>
                          {copySuccess === endpoint.slug ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <a href={endpoint.destinationUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline flex items-center gap-1">
                        {endpoint.destinationUrl}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {endpoint.paused ? (
                          <Badge variant="secondary">Paused</Badge>
                        ) : (
                          <Badge variant="success">Active</Badge>
                        )}
                        {endpoint.verifySignature && (
                          <Badge variant="outline">HMAC</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/dashboard/endpoints/${endpoint.id}`}>
                          <Button variant="ghost" size="sm">
                            <Eye className="h-4 w-4" />
                          </Button>
                        </Link>
                        <Link href={`/dashboard/endpoints/${endpoint.id}/edit`}>
                          <Button variant="ghost" size="sm">
                            <Edit className="h-4 w-4" />
                          </Button>
                        </Link>
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(endpoint.id)} disabled={deletingId === endpoint.id}>
                          {deletingId === endpoint.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}