/* based on codem-isoboxer v0.3.8 https://github.com/madebyhiro/codem-isoboxer/blob/master/LICENSE.txt */

export default function registerBoxProcessors(ISOBox) {
  const processors = ISOBox.prototype._boxProcessors;

  // ISO/IEC 14496-15:2014 - avc1/2/3/4, hev1, hvc1, encv
  processors['avc1'] =
  processors['avc2'] =
  processors['avc3'] =
  processors['avc4'] =
  processors['hvc1'] =
  processors['hev1'] =
  processors['encv'] = function() {
    // SampleEntry fields
    this._procFieldArray('reserved1', 6, 'uint', 8);
    this._procField('data_reference_index', 'uint', 16);
    // VisualSampleEntry fields
    this._procField('pre_defined1', 'uint', 16);
    this._procField('reserved2', 'uint', 16);
    this._procFieldArray('pre_defined2', 3, 'uint', 32);
    this._procField('width', 'uint', 16);
    this._procField('height', 'uint', 16);
    this._procField('horizresolution', 'template', 32);
    this._procField('vertresolution', 'template', 32);
    this._procField('reserved3', 'uint', 32);
    this._procField('frame_count', 'uint', 16);
    this._procFieldArray('compressorname', 32, 'uint', 8);
    this._procField('depth', 'uint', 16);
    this._procField('pre_defined3', 'int', 16);
    // Codec-specific fields
    this._procField('config', 'data', -1);
  };

  // ISO/IEC 14496-12:2012 - 8.6.1.3 Composition Time To Sample Box
  processors['ctts'] = function() {
    this._procFullBox();
    this._procField('entry_count', 'uint', 32);
    this._procEntries('entries', this.entry_count, function(entry) {
      this._procEntryField(entry, 'sample_count', 'uint', 32);
      this._procEntryField(entry, 'sample_offset', (this.version === 1) ? 'int' : 'uint', 32);
    });
  };

  // ISO/IEC 14496-12:2012 - 8.7.2 Data Reference Box
  processors['dref'] = function() {
    this._procFullBox();
    this._procField('entry_count', 'uint', 32);
    this._procSubBoxes('entries', this.entry_count);
  };

  // ISO/IEC 14496-12:2012 - 8.6.6 Edit List Box
  processors['elst'] = function() {
    this._procFullBox();
    this._procField('entry_count', 'uint', 32);
    this._procEntries('entries', this.entry_count, function(entry) {
      this._procEntryField(entry, 'segment_duration', 'uint', (this.version === 1) ? 64 : 32);
      this._procEntryField(entry, 'media_time', 'int', (this.version === 1) ? 64 : 32);
      this._procEntryField(entry, 'media_rate_integer', 'int', 16);
      this._procEntryField(entry, 'media_rate_fraction', 'int', 16);
    });
  };

  // ISO/IEC 23009-1:2014 - 5.10.3.3 Event Message Box
  processors['emsg'] = function() {
    this._procFullBox();
    if(this.version == 1) {
      this._procField('timescale', 'uint', 32);
      this._procField('presentation_time', 'uint', 64);
      this._procField('event_duration', 'uint', 32);
      this._procField('id', 'uint', 32);
      this._procField('scheme_id_uri', 'string', -1);
      this._procField('value', 'string', -1);
    } else {
      this._procField('scheme_id_uri', 'string', -1);
      this._procField('value', 'string', -1);
      this._procField('timescale', 'uint', 32);
      this._procField('presentation_time_delta', 'uint', 32);
      this._procField('event_duration', 'uint', 32);
      this._procField('id', 'uint', 32);
    }
    this._procField('message_data', 'data', -1);
  };

  // ISO/IEC 14496-12:2012 - 8.1.2 Free Space Box
  processors['free'] = processors['skip'] = function() {
    this._procField('data', 'data', -1);
  };

  // ISO/IEC 14496-12:2012 - 8.12.2 Original Format Box
  processors['frma'] = function() {
    this._procField('data_format', 'uint', 32);
  };

  // ISO/IEC 14496-12:2012 - 4.3 File Type Box / 8.16.2 Segment Type Box
  processors['ftyp'] =
  processors['styp'] = function() {
    this._procField('major_brand', 'string', 4);
    this._procField('minor_version', 'uint', 32);
    let nbCompatibleBrands = -1;
    if(this._parsing) {
      nbCompatibleBrands = (this._raw.byteLength - (this._cursor.offset - this._raw.byteOffset)) / 4;
    }
    this._procFieldArray('compatible_brands', nbCompatibleBrands, 'string', 4);
  };

  // ISO/IEC 14496-12:2012 - 8.4.3 Handler Reference Box
  processors['hdlr'] = function() {
    this._procFullBox();
    this._procField('pre_defined', 'uint', 32);
    this._procField('handler_type', 'string', 4);
    this._procFieldArray('reserved', 3, 'uint', 32);
    this._procField('name', 'string', -1);
  };

  // ISO/IEC 14496-12:2012 - 8.1.1 Media Data Box
  processors['mdat'] = function() {
    this._procField('data', 'data', -1);
  };

  // ISO/IEC 14496-12:2012 - 8.4.2 Media Header Box
  processors['mdhd'] = function() {
    this._procFullBox();
    this._procField('creation_time', 'uint', (this.version == 1) ? 64 : 32);
    this._procField('modification_time', 'uint', (this.version == 1) ? 64 : 32);
    this._procField('timescale', 'uint', 32);
    this._procField('duration', 'uint', (this.version == 1) ? 64 : 32);
    if(!this._parsing && typeof this.language === 'string') {
      // In case of writing and language has been set as a string, then convert it into char codes array
      this.language = ((this.language.charCodeAt(0) - 0x60) << 10) |
        ((this.language.charCodeAt(1) - 0x60) << 5) |
        ((this.language.charCodeAt(2) - 0x60));
    }
    this._procField('language', 'uint', 16);
    if(this._parsing) {
      this.language = String.fromCharCode(
        ((this.language >> 10) & 0x1F) + 0x60,
        ((this.language >> 5) & 0x1F) + 0x60,
        (this.language & 0x1F) + 0x60
      );
    }
    this._procField('pre_defined', 'uint', 16);
  };

  // ISO/IEC 14496-12:2012 - 8.8.2 Movie Extends Header Box
  processors['mehd'] = function() {
    this._procFullBox();
    this._procField('fragment_duration', 'uint', (this.version == 1) ? 64 : 32);
  };

  // ISO/IEC 14496-12:2012 - 8.8.5 Movie Fragment Header Box
  processors['mfhd'] = function() {
    this._procFullBox();
    this._procField('sequence_number', 'uint', 32);
  };

  // ISO/IEC 14496-12:2012 - 8.8.11 Movie Fragment Random Access Box
  processors['mfro'] = function() {
    this._procFullBox();
    this._procField('mfra_size', 'uint', 32); // Called mfra_size to distinguish from the normal "size" attribute of a box
  };

  // ISO/IEC 14496-12:2012 - 8.5.2.2 mp4a box (use AudioSampleEntry definition and naming)
  processors['mp4a'] = processors['enca'] = function() {
    // SampleEntry fields
    this._procFieldArray('reserved1', 6, 'uint', 8);
    this._procField('data_reference_index', 'uint', 16);
    // AudioSampleEntry fields
    this._procFieldArray('reserved2', 2, 'uint', 32);
    this._procField('channelcount', 'uint', 16);
    this._procField('samplesize', 'uint', 16);
    this._procField('pre_defined', 'uint', 16);
    this._procField('reserved3', 'uint', 16);
    this._procField('samplerate', 'template', 32);
    // ESDescriptor fields
    this._procSubBoxes('esds', 1);
  };

  // ISO/IEC 14496-12:2012 - 8.2.2 Movie Header Box
  processors['mvhd'] = function() {
    this._procFullBox();
    this._procField('creation_time', 'uint', (this.version == 1) ? 64 : 32);
    this._procField('modification_time', 'uint', (this.version == 1) ? 64 : 32);
    this._procField('timescale', 'uint', 32);
    this._procField('duration', 'uint', (this.version == 1) ? 64 : 32);
    this._procField('rate', 'template', 32);
    this._procField('volume', 'template', 16);
    this._procField('reserved1', 'uint', 16);
    this._procFieldArray('reserved2', 2, 'uint', 32);
    this._procFieldArray('matrix', 9, 'template', 32);
    this._procFieldArray('pre_defined', 6, 'uint', 32);
    this._procField('next_track_ID', 'uint', 32);
  };

  // ISO/IEC 14496-30:2014 - WebVTT Cue Payload Box.
  processors['payl'] = function() {
    this._procField('cue_text', 'utf8');
  };

  // ISO/IEC 14496-12:2012 - 8.16.5 Producer Reference Time
  processors['prft'] = function() {
    this._procFullBox();
    this._procField('reference_track_ID', 'uint', 32);
    this._procField('ntp_timestamp_sec', 'uint', 32);
    this._procField('ntp_timestamp_frac', 'uint', 32);
    this._procField('media_time', 'uint', (this.version == 1) ? 64 : 32);
  };

  // ISO/IEC 23001-7:2011 - 8.1 Protection System Specific Header Box
  processors['pssh'] = function() {
    this._procFullBox();
    this._procFieldArray('SystemID', 16, 'uint', 8);
    this._procField('DataSize', 'uint', 32);
    this._procFieldArray('Data', this.DataSize, 'uint', 8);
  };

  // ISO/IEC 14496-12:2012 - 8.12.5 Scheme Type Box
  processors['schm'] = function() {
    this._procFullBox();
    this._procField('scheme_type', 'uint', 32);
    this._procField('scheme_version', 'uint', 32);

    if(this.flags & 0x000001) {
      this._procField('scheme_uri', 'string', -1);
    }
  };

  // ISO/IEC 14496-12:2012 - 8.6.4.1 sdtp box
  processors['sdtp'] = function() {
    this._procFullBox();

    let sample_count = -1;
    if(this._parsing) {
      sample_count = (this._raw.byteLength - (this._cursor.offset - this._raw.byteOffset));
    }

    this._procFieldArray('sample_dependency_table', sample_count, 'uint', 8);
  };

  // ISO/IEC 14496-12:2012 - 8.16.3 Segment Index Box
  processors['sidx'] = function() {
    this._procFullBox();
    this._procField('reference_ID', 'uint', 32);
    this._procField('timescale', 'uint', 32);
    this._procField('earliest_presentation_time', 'uint', (this.version == 1) ? 64 : 32);
    this._procField('first_offset', 'uint', (this.version == 1) ? 64 : 32);
    this._procField('reserved', 'uint', 16);
    this._procField('reference_count', 'uint', 16);
    this._procEntries('references', this.reference_count, function(entry) {
      if(!this._parsing) {
        entry.reference = (entry.reference_type & 0x00000001) << 31;
        entry.reference |= (entry.referenced_size & 0x7FFFFFFF);
        entry.sap = (entry.starts_with_SAP & 0x00000001) << 31;
        entry.sap |= (entry.SAP_type & 0x00000003) << 28;
        entry.sap |= (entry.SAP_delta_time & 0x0FFFFFFF);
      }
      this._procEntryField(entry, 'reference', 'uint', 32);
      this._procEntryField(entry, 'subsegment_duration', 'uint', 32);
      this._procEntryField(entry, 'sap', 'uint', 32);
      if(this._parsing) {
        entry.reference_type = (entry.reference >> 31) & 0x00000001;
        entry.referenced_size = entry.reference & 0x7FFFFFFF;
        entry.starts_with_SAP = (entry.sap >> 31) & 0x00000001;
        entry.SAP_type = (entry.sap >> 28) & 0x00000007;
        entry.SAP_delta_time = (entry.sap & 0x0FFFFFFF);
      }
    });
  };

  // ISO/IEC 14496-12:2012 - 8.4.5.3 Sound Media Header Box
  processors['smhd'] = function() {
    this._procFullBox();
    this._procField('balance', 'uint', 16);
    this._procField('reserved', 'uint', 16);
  };

  // ISO/IEC 14496-12:2012 - 8.16.4 Subsegment Index Box
  processors['ssix'] = function() {
    this._procFullBox();
    this._procField('subsegment_count', 'uint', 32);
    this._procEntries('subsegments', this.subsegment_count, function(subsegment) {
      this._procEntryField(subsegment, 'ranges_count', 'uint', 32);
      this._procSubEntries(subsegment, 'ranges', subsegment.ranges_count, function(range) {
        this._procEntryField(range, 'level', 'uint', 8);
        this._procEntryField(range, 'range_size', 'uint', 24);
      });
    });
  };

  // ISO/IEC 14496-12:2012 - 8.5.2 Sample Description Box
  processors['stsd'] = function() {
    this._procFullBox();
    this._procField('entry_count', 'uint', 32);
    this._procSubBoxes('entries', this.entry_count);
  };

  // ISO/IEC 14496-12:2012 - 8.6.1.2 Decoding Time To Sample Box
  processors['stts'] = function() {
    this._procFullBox();
    this._procField('entry_count', 'uint', 32);
    this._procEntries('entries', this.entry_count, function(entry) {
      this._procEntryField(entry, 'sample_count', 'uint', 32);
      this._procEntryField(entry, 'sample_delta', 'uint', 32);
    });
  };

  // ISO/IEC 14496-12:2015 - 8.7.7 Sub-Sample Information Box
  processors['subs'] = function() {
    this._procFullBox();
    this._procField('entry_count', 'uint', 32);
    this._procEntries('entries', this.entry_count, function(entry) {
      this._procEntryField(entry, 'sample_delta', 'uint', 32);
      this._procEntryField(entry, 'subsample_count', 'uint', 16);
      this._procSubEntries(entry, 'subsamples', entry.subsample_count, function(subsample) {
        this._procEntryField(subsample, 'subsample_size', 'uint', (this.version === 1) ? 32 : 16);
        this._procEntryField(subsample, 'subsample_priority', 'uint', 8);
        this._procEntryField(subsample, 'discardable', 'uint', 8);
        this._procEntryField(subsample, 'codec_specific_parameters', 'uint', 32);
      });
    });
  };

  // ISO/IEC 23001-7:2011 - 8.2 Track Encryption Box
  processors['tenc'] = function() {
    this._procFullBox();
    this._procField('default_IsEncrypted', 'uint', 24);
    this._procField('default_IV_size', 'uint', 8);
    this._procFieldArray('default_KID', 16, 'uint', 8);
  };

  // ISO/IEC 14496-12:2012 - 8.8.12 Track Fragmnent Decode Time
  processors['tfdt'] = function() {
    this._procFullBox();
    this._procField('baseMediaDecodeTime', 'uint', (this.version == 1) ? 64 : 32);
  };

  // ISO/IEC 14496-12:2012 - 8.8.7 Track Fragment Header Box
  processors['tfhd'] = function() {
    this._procFullBox();
    this._procField('track_ID', 'uint', 32);
    if(this.flags & 0x01) this._procField('base_data_offset', 'uint', 64);
    if(this.flags & 0x02) this._procField('sample_description_offset', 'uint', 32);
    if(this.flags & 0x08) this._procField('default_sample_duration', 'uint', 32);
    if(this.flags & 0x10) this._procField('default_sample_size', 'uint', 32);
    if(this.flags & 0x20) this._procField('default_sample_flags', 'uint', 32);
  };

  // ISO/IEC 14496-12:2012 - 8.8.10 Track Fragment Random Access Box
  processors['tfra'] = function() {
    this._procFullBox();
    this._procField('track_ID', 'uint', 32);
    if(!this._parsing) {
      this.reserved = 0;
      this.reserved |= (this.length_size_of_traf_num & 0x00000030) << 4;
      this.reserved |= (this.length_size_of_trun_num & 0x0000000C) << 2;
      this.reserved |= (this.length_size_of_sample_num & 0x00000003);
    }
    this._procField('reserved', 'uint', 32);
    if(this._parsing) {
      this.length_size_of_traf_num = (this.reserved & 0x00000030) >> 4;
      this.length_size_of_trun_num = (this.reserved & 0x0000000C) >> 2;
      this.length_size_of_sample_num = (this.reserved & 0x00000003);
    }
    this._procField('number_of_entry', 'uint', 32);
    this._procEntries('entries', this.number_of_entry, function(entry) {
      this._procEntryField(entry, 'time', 'uint', (this.version === 1) ? 64 : 32);
      this._procEntryField(entry, 'moof_offset', 'uint', (this.version === 1) ? 64 : 32);
      this._procEntryField(entry, 'traf_number', 'uint', (this.length_size_of_traf_num + 1) * 8);
      this._procEntryField(entry, 'trun_number', 'uint', (this.length_size_of_trun_num + 1) * 8);
      this._procEntryField(entry, 'sample_number', 'uint', (this.length_size_of_sample_num + 1) * 8);
    });
  };

  // ISO/IEC 14496-12:2012 - 8.3.2 Track Header Box
  processors['tkhd'] = function() {
    this._procFullBox();
    this._procField('creation_time', 'uint', (this.version == 1) ? 64 : 32);
    this._procField('modification_time', 'uint', (this.version == 1) ? 64 : 32);
    this._procField('track_ID', 'uint', 32);
    this._procField('reserved1', 'uint', 32);
    this._procField('duration', 'uint', (this.version == 1) ? 64 : 32);
    this._procFieldArray('reserved2', 2, 'uint', 32);
    this._procField('layer', 'uint', 16);
    this._procField('alternate_group', 'uint', 16);
    this._procField('volume', 'template', 16);
    this._procField('reserved3', 'uint', 16);
    this._procFieldArray('matrix', 9, 'template', 32);
    this._procField('width', 'template', 32);
    this._procField('height', 'template', 32);
  };

  // ISO/IEC 14496-12:2012 - 8.8.3 Track Extends Box
  processors['trex'] = function() {
    this._procFullBox();
    this._procField('track_ID', 'uint', 32);
    this._procField('default_sample_description_index', 'uint', 32);
    this._procField('default_sample_duration', 'uint', 32);
    this._procField('default_sample_size', 'uint', 32);
    this._procField('default_sample_flags', 'uint', 32);
  };

  // ISO/IEC 14496-12:2012 - 8.8.8 Track Run Box
  // Note: the 'trun' box has a direct relation to the 'tfhd' box for defaults.
  // These defaults are not set explicitly here, but are left to resolve for the user.
  processors['trun'] = function() {
    this._procFullBox();
    this._procField('sample_count', 'uint', 32);
    if(this.flags & 0x1) this._procField('data_offset', 'int', 32);
    if(this.flags & 0x4) this._procField('first_sample_flags', 'uint', 32);
    this._procEntries('samples', this.sample_count, function(sample) {
      if(this.flags & 0x100) this._procEntryField(sample, 'sample_duration', 'uint', 32);
      if(this.flags & 0x200) this._procEntryField(sample, 'sample_size', 'uint', 32);
      if(this.flags & 0x400) this._procEntryField(sample, 'sample_flags', 'uint', 32);
      if(this.flags & 0x800) this._procEntryField(sample, 'sample_composition_time_offset', (this.version === 1) ? 'int' : 'uint', 32);
    });
  };

  // ISO/IEC 14496-12:2012 - 8.7.2 Data Reference Box
  processors['url '] = processors['urn '] = function() {
    this._procFullBox();
    if(this.type === 'urn ') {
      this._procField('name', 'string', -1);
    }
    this._procField('location', 'string', -1);
  };

  // ISO/IEC 14496-30:2014 - WebVTT Source Label Box
  processors['vlab'] = function() {
    this._procField('source_label', 'utf8');
  };

  // ISO/IEC 14496-12:2012 - 8.4.5.2 Video Media Header Box
  processors['vmhd'] = function() {
    this._procFullBox();
    this._procField('graphicsmode', 'uint', 16);
    this._procFieldArray('opcolor', 3, 'uint', 16);
  };

  // ISO/IEC 14496-30:2014 - WebVTT Configuration Box
  processors['vttC'] = function() {
    this._procField('config', 'utf8');
  };

  // ISO/IEC 14496-30:2014 - WebVTT Empty Sample Box
  processors['vtte'] = function() {
    // Nothing should happen here.
  };

  processors['stco'] = function() {
    this._procFullBox();
    this._procField('entry_count', 'uint', 32);
    this._procFieldArray('chunk_offsets', this.entry_count, 'uint', 32);
  };

  processors['stsz'] = function() {
    this._procFullBox();
    this._procField('sample_size', 'uint', 32);
    this._procField('sample_count', 'uint', 32);
    if(this.sample_size === 0) {
      this._procFieldArray('entry_sizes', this.sample_count, 'uint', 32);
    }
  };

  processors['stsc'] = function() {
    this._procFullBox();
    this._procField('entry_count', 'uint', 32);
    this._procEntries('entries', this.entry_count, function(entry) {
      this._procEntryField(entry, 'first_chunk', 'uint', 32);
      this._procEntryField(entry, 'samples_per_chunk', 'uint', 32);
      this._procEntryField(entry, 'sample_description_index', 'uint', 32);
    });
  };

  processors['stss'] = function() {
    this._procFullBox();
    this._procField('entry_count', 'uint', 32);
    this._procFieldArray('sample_numbers', this.entry_count, 'uint', 32);
  };

  processors['Opus'] = function() {
    // SampleEntry
    this._procFieldArray('reserved1', 3, 'uint', 16);
    this._procField('data_reference_index', 'uint', 16);
    // AudioSampleEntry
    this._procFieldArray('reserved2', 2, 'uint', 32);
    this._procField('channel_count', 'uint', 16);
    this._procField('sample_size', 'uint', 16);
    this._procFieldArray('reserved3', 2, 'uint', 16);
    this._procField('samplerate', 'template', 32);
    this._procSubBoxes('entries');
  };

  processors['dOps'] = function() {
    this._procField('version', 'int', 8);
    this._procField('output_channel_count', 'uint', 8);
    this._procField('pre_skip', 'uint', 16);
    this._procField('input_sample_rate', 'uint', 32);
    this._procField('output_gain', 'uint', 16);
    this._procField('channel_mapping_family', 'uint', 8);
    if(this.channel_mapping_family !== 0) {
      this._procField('stream_count', 'uint', 8);
      this._procField('coupled_count', 'uint', 8);
      this._procFieldArray('channel_mapping', this.output_channel_count, 'uint', 8);
    }
  };

  processors['fLaC'] = function() {
    // SampleEntry
    this._procFieldArray('reserved1', 3, 'uint', 16);
    this._procField('data_reference_index', 'uint', 16);
    // AudioSampleEntry
    this._procFieldArray('reserved2', 2, 'uint', 32);
    this._procField('channel_count', 'uint', 16);
    this._procField('sample_size', 'uint', 16);
    this._procFieldArray('reserved3', 2, 'uint', 16);
    this._procField('sample_rate', 'template', 32);
    this._procSubBoxes('entries');
  };

  processors['dfLa'] = function() {
    this._procFullBox();
  };

  processors['btrt'] = function() {
    this._procField('bufferSizeDB', 'uint', 32);
    this._procField('maxBitrate', 'uint', 32);
    this._procField('avgBitrate', 'uint', 32);
  };
}
