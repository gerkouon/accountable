from __future__ import annotations

from fastapi import APIRouter, Response

from app.auth.person import Person
from app.config import Now
from app.db import Conn
from app.organizations import service
from app.organizations.schemas import (
    DeleteImpact,
    OrganizationCreate,
    OrganizationDetail,
    OrganizationOut,
    OrganizationUpdate,
)

router = APIRouter(prefix="/api/organizations", tags=["organizations"])


@router.get("", response_model=list[OrganizationOut])
def list_organizations(conn: Conn):
    return service.list_organizations(conn)


@router.post("", response_model=OrganizationOut, status_code=201)
def create_organization(body: OrganizationCreate, conn: Conn, now: Now, person: Person):
    return service.create_organization(conn, body.model_dump(), now, person)


@router.get("/{organization_id}", response_model=OrganizationDetail)
def get_organization(organization_id: int, conn: Conn):
    return service.get_detail(conn, organization_id)


@router.patch("/{organization_id}", response_model=OrganizationOut)
def update_organization(
    organization_id: int, body: OrganizationUpdate, conn: Conn, now: Now, person: Person
):
    values = body.model_dump(include=body.model_fields_set)
    return service.update_organization(conn, organization_id, values, now, person)


@router.delete("/{organization_id}", status_code=204)
def delete_organization(organization_id: int, conn: Conn):
    service.delete_organization(conn, organization_id)
    return Response(status_code=204)


@router.get("/{organization_id}/delete-impact", response_model=DeleteImpact)
def delete_impact(organization_id: int, conn: Conn):
    return service.delete_impact(conn, organization_id)
