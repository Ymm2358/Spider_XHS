"""extend notes with metrics columns and note_snapshots

Revision ID: b7d41c2f9a30
Revises: 60cd5c95fde1
Create Date: 2026-11-12 14:20:00.000000
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b7d41c2f9a30'
down_revision: Union[str, None] = '60cd5c95fde1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('notes', schema=None) as batch_op:
        batch_op.add_column(sa.Column('author_id', sa.String(length=128), nullable=False, server_default=''))
        batch_op.add_column(sa.Column('author_fans', sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column('liked', sa.Integer(), nullable=False, server_default='0'))
        batch_op.add_column(sa.Column('collected', sa.Integer(), nullable=False, server_default='0'))
        batch_op.add_column(sa.Column('comment', sa.Integer(), nullable=False, server_default='0'))
        batch_op.add_column(sa.Column('share', sa.Integer(), nullable=False, server_default='0'))
        batch_op.add_column(sa.Column('publish_ts', sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column('publish_text', sa.String(length=64), nullable=False, server_default=''))
        batch_op.add_column(sa.Column('note_type', sa.String(length=32), nullable=False, server_default=''))
        batch_op.add_column(sa.Column('image_count', sa.Integer(), nullable=False, server_default='0'))
        batch_op.add_column(sa.Column('url', sa.Text(), nullable=False, server_default=''))
        batch_op.add_column(sa.Column('keyword', sa.String(length=128), nullable=False, server_default=''))
        batch_op.add_column(sa.Column('cover_url', sa.Text(), nullable=False, server_default=''))
        batch_op.add_column(sa.Column('last_seen', sa.DateTime(), nullable=True))
        batch_op.create_index('ix_notes_keyword', ['keyword'], unique=False)
        batch_op.create_index('ix_notes_publish_ts', ['publish_ts'], unique=False)
        batch_op.create_index('ux_notes_platform_note_id', ['platform', 'note_id'], unique=True)

    op.create_table(
        'note_snapshots',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('note_id', sa.Integer(), nullable=False),
        sa.Column('ts', sa.DateTime(), server_default=sa.text('CURRENT_TIMESTAMP'), nullable=False),
        sa.Column('liked', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('collected', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('comment', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('share', sa.Integer(), nullable=False, server_default='0'),
        sa.ForeignKeyConstraint(['note_id'], ['notes.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('note_snapshots', schema=None) as batch_op:
        batch_op.create_index('ix_note_snapshots_note_id', ['note_id'], unique=False)
        batch_op.create_index('ix_note_snapshots_ts', ['ts'], unique=False)


def downgrade() -> None:
    with op.batch_alter_table('note_snapshots', schema=None) as batch_op:
        batch_op.drop_index('ix_note_snapshots_ts')
        batch_op.drop_index('ix_note_snapshots_note_id')
    op.drop_table('note_snapshots')

    with op.batch_alter_table('notes', schema=None) as batch_op:
        batch_op.drop_index('ux_notes_platform_note_id')
        batch_op.drop_index('ix_notes_publish_ts')
        batch_op.drop_index('ix_notes_keyword')
        batch_op.drop_column('last_seen')
        batch_op.drop_column('cover_url')
        batch_op.drop_column('keyword')
        batch_op.drop_column('url')
        batch_op.drop_column('image_count')
        batch_op.drop_column('note_type')
        batch_op.drop_column('publish_text')
        batch_op.drop_column('publish_ts')
        batch_op.drop_column('share')
        batch_op.drop_column('comment')
        batch_op.drop_column('collected')
        batch_op.drop_column('liked')
        batch_op.drop_column('author_fans')
        batch_op.drop_column('author_id')
