import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { voteOnImage } from '@/lib/postActions';

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const { imageId, type } = await request.json();

    const sequentialId = parseInt(imageId, 10);
    if (isNaN(sequentialId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid image ID' },
        { status: 400 }
      );
    }

    if (!['upvote', 'downvote', ''].includes(type)) {
      return NextResponse.json(
        { success: false, error: 'Invalid vote type' },
        { status: 400 }
      );
    }

    // Get image
    const imgResult = await query(
      `SELECT id FROM images WHERE sequential_id = $1`,
      [sequentialId]
    );
    if (imgResult.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Image not found' },
        { status: 404 }
      );
    }

    const imageDbId = imgResult.rows[0].id;

    const { userVote, upvotes, downvotes } = await voteOnImage(user.id, imageDbId, type);

    return NextResponse.json({
      success: true,
      upvotes,
      downvotes,
      userVote,
    });
  } catch (error: any) {
    console.error('Error voting:', error);

    if (error.message === 'Unauthorized') {
      return NextResponse.json(
        { success: false, error: 'You must be logged in to vote' },
        { status: 401 }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Failed to process vote' },
      { status: 500 }
    );
  }
}
